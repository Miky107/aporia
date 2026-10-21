import { describe, expect, it } from "vitest";
import type { ProviderEvent } from "../../domain/events.js";
import type { ModelRequest, RequestMessage } from "../../domain/request.js";
import { createVirtualClock, type VirtualClock } from "../../testing/virtual-clock.js";
import { type AgentBackend, type AgentBackendEvent, AgentBackendError } from "./backend.js";
import { type AgentProviderOptions, createAgentProvider } from "./agent-provider.js";

type Turn =
  readonly AgentBackendEvent[] | ((signal: AbortSignal) => AsyncIterable<AgentBackendEvent>);

const DONE: readonly AgentBackendEvent[] = [
  { type: "message", text: "ok" },
  { type: "done", stopReason: "end_turn" },
];

/** In-memory backend. Each prompt consumes the next scripted turn, or answers "ok". */
class FakeBackend implements AgentBackend {
  readonly starts: string[] = [];
  readonly prompts: { readonly sessionId: string; readonly text: string }[] = [];
  readonly closed: string[] = [];
  readonly cancelled: string[] = [];
  failStart: AgentBackendError | undefined;
  private nextId = 0;

  constructor(private readonly turns: Turn[] = []) {}

  startSession(input: { readonly agentId: string; readonly threadId: string }): Promise<string> {
    if (this.failStart) return Promise.reject(this.failStart);
    this.starts.push(`${input.threadId}|${input.agentId}`);
    this.nextId += 1;
    return Promise.resolve(`session-${String(this.nextId)}`);
  }

  async *prompt(
    sessionId: string,
    text: string,
    signal: AbortSignal,
  ): AsyncIterable<AgentBackendEvent> {
    this.prompts.push({ sessionId, text });
    const turn = this.turns.shift() ?? DONE;
    if (typeof turn === "function") {
      yield* turn(signal);
      return;
    }
    yield* turn;
  }

  cancel(sessionId: string): Promise<void> {
    this.cancelled.push(sessionId);
    return Promise.resolve();
  }

  close(sessionId: string): Promise<void> {
    this.closed.push(sessionId);
    return Promise.resolve();
  }
}

const user = (text: string): RequestMessage => ({ role: "user", text });
const assistant = (text: string): RequestMessage => ({ role: "assistant", text });

function request(
  messages: readonly RequestMessage[],
  options: { system?: readonly string[]; json?: boolean } = {},
): ModelRequest {
  return {
    model: { modelId: "agent-claude-code", providerModelId: "claude-code" },
    system: (options.system ?? []).map((text) => ({ text, cache: false })),
    messages,
    output: options.json
      ? { kind: "json", strategy: "json-object", name: "answer", schema: { type: "object" } }
      : { kind: "text" },
    maxOutputTokens: 1000,
    reasoning: "off",
  };
}

async function drain(stream: AsyncIterable<ProviderEvent>): Promise<ProviderEvent[]> {
  const out: ProviderEvent[] = [];
  for await (const event of stream) out.push(event);
  return out;
}

interface Harness {
  readonly backend: FakeBackend;
  readonly clock: VirtualClock;
  readonly run: (req: ModelRequest, threadId?: string) => Promise<ProviderEvent[]>;
  readonly provider: ReturnType<typeof createAgentProvider>;
}

function harness(turns: Turn[] = [], options: Partial<AgentProviderOptions> = {}): Harness {
  const backend = new FakeBackend(turns);
  const clock = createVirtualClock();
  const provider = createAgentProvider({ backend, clock, ...options });
  const run = (req: ModelRequest, threadId?: string): Promise<ProviderEvent[]> =>
    drain(
      provider.stream(
        req,
        new AbortController().signal,
        threadId === undefined ? undefined : { sessionId: threadId },
      ),
    );
  return { backend, clock, run, provider };
}

const errorOf = (events: readonly ProviderEvent[]): ProviderEvent | undefined =>
  events.find((e) => e.type === "error");
const textOf = (events: readonly ProviderEvent[]): string =>
  events.flatMap((e) => (e.type === "text-delta" ? [e.text] : [])).join("");

describe("createAgentProvider", () => {
  it("describes itself as an agent adapter", () => {
    const { provider } = harness();
    expect(provider.id).toBe("agent");
    expect(provider.adapter.kind).toBe("agent");
  });

  it("streams text output as it arrives and ends with usage and finish", async () => {
    const { run } = harness([
      [
        { type: "message", text: "Hel" },
        { type: "message", text: "lo" },
        { type: "done", stopReason: "end_turn" },
      ],
    ]);
    const events = await run(request([user("hi")]), "t1");
    expect(events.filter((e) => e.type === "text-delta")).toEqual([
      { type: "text-delta", text: "Hel" },
      { type: "text-delta", text: "lo" },
    ]);
    expect(events.at(-2)?.type).toBe("usage");
    expect(events.at(-1)).toEqual({ type: "finish", reason: "stop" });
  });

  it("buffers JSON output, counts activity as liveness and emits the last fenced JSON block", async () => {
    const reply = 'Working on it.\n```json\n{"draft": true}\n```\nFinal:\n```json\n{"a": 1}\n```';
    const { run } = harness([
      [
        { type: "activity", chars: 12 },
        { type: "message", text: reply },
        { type: "done", stopReason: "end_turn" },
      ],
    ]);
    const events = await run(request([user("hi")], { json: true }), "t1");
    expect(events[1]).toEqual({ type: "reasoning-delta", chars: 12 });
    expect(textOf(events)).toBe('{"a": 1}');
    expect(events.at(-1)).toEqual({ type: "finish", reason: "stop" });
  });
});

describe("createAgentProvider prompt deltas", () => {
  it("sends only the parts the session has not read", async () => {
    const { backend, run } = harness();
    const schema = "Answer as JSON matching the schema.";
    await run(request([user("alpha question")], { system: [schema] }), "t1");
    await run(
      request([user("alpha question"), assistant("alpha answer"), user("beta question")], {
        system: [schema],
      }),
      "t1",
    );
    const [first, second] = backend.prompts;
    expect(first?.text).toContain(schema);
    expect(first?.text).toContain("alpha question");
    expect(second?.text).toContain("beta question");
    expect(second?.text).not.toContain(schema);
    expect(second?.text).not.toContain("alpha question");
    expect(second?.sessionId).toBe(first?.sessionId);
    expect(backend.starts).toHaveLength(1);
  });

  it("sends a short notice when nothing changed since the last turn", async () => {
    const { backend, run } = harness();
    const req = request([user("same question")]);
    await run(req, "t1");
    await run(req, "t1");
    expect(backend.prompts[1]?.text).toContain("Nothing changed");
  });
});

describe("session reuse and recovery", () => {
  it("keeps a session per thread and starts another for a different thread", async () => {
    const { backend, run } = harness();
    await run(request([user("a")]), "t1");
    await run(request([user("b")]), "t2");
    await run(request([user("c")]), "t1");
    expect(backend.starts).toEqual(["t1|claude-code", "t2|claude-code"]);
  });

  it("closes the session after an agent error and restores the last reply in the next session", async () => {
    const { backend, run } = harness([
      [
        { type: "message", text: "first reply" },
        { type: "done", stopReason: "end_turn" },
      ],
      [{ type: "error", code: "agent_error", message: "boom" }],
    ]);
    await run(request([user("one")]), "t1");
    const failed = await run(request([user("two")]), "t1");
    expect(errorOf(failed)).toMatchObject({
      type: "error",
      error: { kind: "server", retryable: true },
    });
    expect(backend.closed).toEqual(["session-1"]);
    await run(request([user("three")]), "t1");
    expect(backend.starts).toHaveLength(2);
    expect(backend.prompts[2]?.text).toContain("first reply");
  });

  it("maps a missing agent to a non-retryable invalid_request error", async () => {
    const { backend, run } = harness();
    backend.failStart = new AgentBackendError("not_available", "claude not on PATH");
    const events = await run(request([user("x")]), "t1");
    expect(events[0]).toEqual({ type: "start" });
    expect(events[1]).toMatchObject({
      type: "error",
      error: { kind: "invalid_request", retryable: false },
    });
    expect(events).toHaveLength(2);
  });
});

describe("cancel and lifecycle", () => {
  it("reports an aborted turn as aborted, cancels the agent and drops the session", async () => {
    const partial: Turn = async function* (signal: AbortSignal) {
      yield { type: "message", text: "partial" };
      await new Promise<void>((resolve) => {
        if (signal.aborted) resolve();
        else
          signal.addEventListener(
            "abort",
            () => {
              resolve();
            },
            { once: true },
          );
      });
      yield { type: "done", stopReason: "cancelled" };
    };
    const { backend, provider } = harness([partial]);
    const controller = new AbortController();
    const stream = provider.stream(request([user("long")]), controller.signal, { sessionId: "t1" });
    const iterator = stream[Symbol.asyncIterator]();
    await iterator.next();
    await iterator.next();
    controller.abort();
    const rest: ProviderEvent[] = [];
    for (let step = await iterator.next(); !step.done; step = await iterator.next()) {
      rest.push(step.value);
    }
    expect(rest.at(-1)).toEqual({ type: "finish", reason: "aborted" });
    expect(backend.cancelled).toEqual(["session-1"]);
    expect(backend.closed).toEqual(["session-1"]);
  });

  it("closes the session when the consumer abandons the stream", async () => {
    const { backend, provider } = harness([
      [
        { type: "message", text: "a" },
        { type: "message", text: "b" },
        { type: "done", stopReason: "end_turn" },
      ],
    ]);
    const stream = provider.stream(request([user("x")]), new AbortController().signal, {
      sessionId: "t1",
    });
    const iterator = stream[Symbol.asyncIterator]();
    await iterator.next();
    await iterator.next();
    await iterator.return?.(undefined);
    expect(backend.closed).toEqual(["session-1"]);
  });
});

describe("rotation, eviction and concurrency", () => {
  it("rotates a session after maxTurns turns", async () => {
    const { backend, run } = harness([], { maxTurns: 2 });
    await run(request([user("1")]), "t1");
    await run(request([user("2")]), "t1");
    await run(request([user("3")]), "t1");
    expect(backend.starts).toHaveLength(2);
    expect(backend.closed).toEqual(["session-1"]);
  });

  it("closes sessions idle past the TTL", async () => {
    const { backend, clock, run } = harness([], { idleTtlMs: 1000 });
    await run(request([user("1")]), "t1");
    await clock.advance(1500);
    await run(request([user("2")]), "t1");
    expect(backend.starts).toHaveLength(2);
    expect(backend.closed).toEqual(["session-1"]);
  });

  it("evicts the least recently used session beyond maxLive", async () => {
    const { backend, run } = harness([], { maxLive: 1 });
    await run(request([user("a")]), "t1");
    await run(request([user("b")]), "t2");
    expect(backend.closed).toEqual(["session-1"]);
  });

  it("closes the session of a call without scope once the turn ends", async () => {
    const { backend, run } = harness();
    const events = await run(request([user("x")]));
    expect(events.at(-1)).toEqual({ type: "finish", reason: "stop" });
    expect(backend.closed).toEqual(["session-1"]);
  });

  it("runs turns of one thread one at a time", async () => {
    const log: string[] = [];
    const slow: Turn = async function* () {
      log.push("start");
      await Promise.resolve();
      log.push("end");
      yield { type: "done", stopReason: "end_turn" };
    };
    const { provider } = harness([slow, slow]);
    const stream = (): Promise<ProviderEvent[]> =>
      drain(
        provider.stream(request([user("x")]), new AbortController().signal, { sessionId: "t1" }),
      );
    await Promise.all([stream(), stream()]);
    expect(log).toEqual(["start", "end", "start", "end"]);
  });
});
