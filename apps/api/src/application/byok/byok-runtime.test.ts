import {
  runtimeError,
  type InvocationRecord,
  type ModelRuntime,
  type RunContext,
  type RuntimeEvent,
  type TaskDefinition,
  type TaskErrorKind,
  type TaskResult,
} from "@aporia/model-runtime";
import { describe, expect, it } from "vitest";
import {
  withByok,
  type ByokRouting,
  type FlaggedStatus,
  type UserRuntime,
} from "./byok-runtime.js";

const KEY = "sk-learner-secret-0001";
const TASK = {} as TaskDefinition<string, unknown>;

interface FakeRuntime extends ModelRuntime {
  readonly contexts: RunContext[];
}

function fakeRuntime(result: TaskResult<unknown>): FakeRuntime {
  const contexts: RunContext[] = [];
  async function* stream<I, O>(
    _task: TaskDefinition<I, O>,
    _input: I,
    ctx: RunContext,
  ): AsyncGenerator<RuntimeEvent<O>> {
    contexts.push(ctx);
    await Promise.resolve();
    yield { type: "text", text: "partial" };
    yield { type: "done", result: result as TaskResult<O> };
  }
  return { contexts, stream, run: () => Promise.reject(new Error("unused")) };
}

const invocationOf = (
  attempts: readonly { modelId: string; outcome: string }[],
): InvocationRecord => ({ attempts }) as unknown as InvocationRecord;

const OK: TaskResult<unknown> = {
  ok: true,
  output: "fine",
  invocation: invocationOf([]),
  degraded: false,
  cached: false,
};

function failed(
  options: {
    kind?: TaskErrorKind;
    committed?: boolean;
    attempts?: { modelId: string; outcome: string }[];
  } = {},
): TaskResult<unknown> {
  return {
    ok: false,
    error: {
      kind: options.kind ?? "provider_unavailable",
      causes: [runtimeError("auth", `rejected key ${KEY}`)],
    },
    invocation: invocationOf(options.attempts ?? []),
    committed: options.committed ?? false,
  };
}

function ctxOf(overrides: Partial<RunContext> = {}): RunContext {
  return {
    sessionId: "session-1",
    turnId: "turn-1",
    assembled: { blocks: [] },
    signal: new AbortController().signal,
    tenancy: {
      mode: "cloud",
      privacy: "cloud",
      budget: { limitMicroUsd: null, spentMicroUsd: 0, reservedMicroUsd: 0 },
    },
    aiMode: "live",
    ...overrides,
  };
}

interface FakeRouting extends ByokRouting {
  readonly flags: [string, string, FlaggedStatus][];
  readonly resolved: string[];
}

function routingOf(options: {
  owner?: string;
  user?: UserRuntime;
  cloudFallback?: boolean;
}): FakeRouting {
  const flags: [string, string, FlaggedStatus][] = [];
  const resolved: string[] = [];
  return {
    flags,
    resolved,
    resolve: (ownerId) => {
      resolved.push(ownerId);
      return Promise.resolve(options.user);
    },
    flag: (ownerId, provider, status) => {
      flags.push([ownerId, provider, status]);
      return Promise.resolve();
    },
    cloudFallback: options.cloudFallback ?? false,
    owner: () => options.owner,
  };
}

const userOf = (runtime: ModelRuntime): UserRuntime => ({
  runtime,
  providerOf: new Map([
    ["gpt-5-mini", "openai"],
    ["claude-haiku-5-5", "anthropic"],
  ]),
  keys: [KEY],
});

async function collect(
  runtime: ModelRuntime,
  ctx: RunContext = ctxOf(),
): Promise<RuntimeEvent<unknown>[]> {
  const events: RuntimeEvent<unknown>[] = [];
  for await (const event of runtime.stream(TASK, "input", ctx)) events.push(event);
  return events;
}

describe("withByok routing", () => {
  it("runs on Cloud with no owner in scope or no text connection", async () => {
    const inner = fakeRuntime(OK);
    const user = fakeRuntime(OK);
    await collect(withByok(inner, routingOf({ user: userOf(user) })));
    const unconnected = routingOf({ owner: "learner-1" });
    await collect(withByok(inner, unconnected));
    expect(inner.contexts).toHaveLength(2);
    expect(user.contexts).toHaveLength(0);
    expect(unconnected.resolved).toEqual(["learner-1"]);
  });

  it("routes a connected learner's task through their own runtime as tenancy byok", async () => {
    const inner = fakeRuntime(OK);
    const user = fakeRuntime(OK);
    const events = await collect(
      withByok(inner, routingOf({ owner: "learner-1", user: userOf(user) })),
    );
    expect(events.map((event) => event.type)).toEqual(["text", "done"]);
    expect(user.contexts[0]?.tenancy.mode).toBe("byok");
    expect(inner.contexts).toHaveLength(0);
  });

  it("keeps recorded runs and local-only privacy on the operator's runtime", async () => {
    const inner = fakeRuntime(OK);
    const user = fakeRuntime(OK);
    const runtime = withByok(inner, routingOf({ owner: "learner-1", user: userOf(user) }));
    await collect(runtime, ctxOf({ aiMode: "recorded" }));
    await collect(runtime, ctxOf({ tenancy: { ...ctxOf().tenancy, privacy: "local_only" } }));
    expect(inner.contexts).toHaveLength(2);
    expect(user.contexts).toHaveLength(0);
  });

  it("returns the final result from run", async () => {
    const runtime = withByok(
      fakeRuntime(OK),
      routingOf({ owner: "learner-1", user: userOf(fakeRuntime(OK)) }),
    );
    expect(await runtime.run(TASK, "input", ctxOf())).toMatchObject({ ok: true, output: "fine" });
  });
});

describe("withByok failures (ADR-028 §4)", () => {
  it("flags auth and quota failures, scrubs the key and never retries on Cloud by default", async () => {
    const inner = fakeRuntime(OK);
    const attempts = [
      { modelId: "gpt-5-mini", outcome: "auth" },
      { modelId: "claude-haiku-5-5", outcome: "quota" },
      { modelId: "unknown", outcome: "auth" },
    ];
    const routing = routingOf({
      owner: "learner-1",
      user: userOf(fakeRuntime(failed({ attempts }))),
    });
    const events = await collect(withByok(inner, routing));
    const done = events.at(-1);
    expect(routing.flags).toEqual([
      ["learner-1", "openai", "auth_error"],
      ["learner-1", "anthropic", "quota"],
    ]);
    expect(inner.contexts).toHaveLength(0);
    expect(
      done?.type === "done" && !done.result.ok ? done.result.error.causes[0]?.message : "",
    ).toBe("rejected key [redacted]");
  });

  it("retries on Cloud only when policy allows it and nothing reached the learner", async () => {
    const cases: [TaskResult<unknown>, number][] = [
      [failed(), 1],
      [failed({ committed: true }), 0],
      [failed({ kind: "aborted" }), 0],
      [failed({ kind: "deadline" }), 0],
    ];
    for (const [result, cloudCalls] of cases) {
      const inner = fakeRuntime(OK);
      await collect(
        withByok(
          inner,
          routingOf({ owner: "learner-1", user: userOf(fakeRuntime(result)), cloudFallback: true }),
        ),
      );
      expect(inner.contexts).toHaveLength(cloudCalls);
    }
  });
});
