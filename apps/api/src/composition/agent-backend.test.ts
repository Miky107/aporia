import type { AgentGateway } from "@aporia/agent-gateway";
import { acpGateway, cleanup } from "@aporia/agent-gateway/testing";
import {
  createModelRegistry,
  type ModelProvider,
  type ModelRequest,
  type ProviderEvent,
  type RequestMessage,
} from "@aporia/model-runtime";
import { AGENT_PROVIDER_ID } from "@aporia/model-runtime/agent";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { type AgentComposition, composeAgents, withAgentModels } from "./agent-backend.js";
import { buildCatalog } from "./model-runtime.js";

const clock = { now: () => new Date("2026-10-21T10:00:00.000Z") };
const Answer = z.object({ echoed: z.string() });
const MODEL = { modelId: "agent-claude-code", providerModelId: "claude-code" };

const compositions: AgentComposition[] = [];

afterEach(async () => {
  await Promise.all(compositions.splice(0).map((agents) => agents.dispose()));
  await cleanup();
});

/** Composes the agent provider over a gateway. The test gateway is shut down by `cleanup`. */
function compose(gateway: AgentGateway): AgentComposition {
  const agents = composeAgents({ clock, gateway });
  compositions.push(agents);
  return agents;
}

function providerOf(agents: AgentComposition): ModelProvider {
  const provider = agents.providers.get(AGENT_PROVIDER_ID);
  if (provider === undefined) throw new Error("agent provider is not composed");
  return provider;
}

async function run(
  agents: AgentComposition,
  req: ModelRequest,
  threadId: string,
): Promise<ProviderEvent[]> {
  const events: ProviderEvent[] = [];
  for await (const event of providerOf(agents).stream(req, new AbortController().signal, {
    sessionId: threadId,
  })) {
    events.push(event);
  }
  return events;
}

const user = (text: string): RequestMessage => ({ role: "user", text });
const assistant = (text: string): RequestMessage => ({ role: "assistant", text });

function request(messages: readonly RequestMessage[], json = true): ModelRequest {
  return {
    model: MODEL,
    system: [{ text: "Answer as JSON.", cache: false }],
    messages,
    output: json
      ? { kind: "json", strategy: "json-object", name: "answer", schema: { type: "object" } }
      : { kind: "text" },
    maxOutputTokens: 1000,
    reasoning: "off",
  };
}

const textOf = (events: readonly ProviderEvent[]): string =>
  events.flatMap((event) => (event.type === "text-delta" ? [event.text] : [])).join("");

/** Parses the streamed reply and validates it, so a reply that is not the schema fails the test. */
const answerOf = (events: readonly ProviderEvent[]): z.infer<typeof Answer> =>
  Answer.parse(JSON.parse(textOf(events)));

describe("agent turns through the gateway", () => {
  it("returns a Zod-valid JSON answer from a full run", async () => {
    const agents = compose(acpGateway("echo"));
    const events = await run(agents, request([user("summarise chapter 1")]), "thread-full");
    expect(answerOf(events).echoed).toContain("summarise chapter 1");
    expect(events.at(-1)).toEqual({ type: "finish", reason: "stop" });
  });

  it("repairs a non-JSON reply inside the same session", async () => {
    const agents = compose(acpGateway("invalid-then-echo"));
    const first = await run(agents, request([user("explain fractions")]), "thread-repair");
    expect(() => answerOf(first)).toThrow();
    const repair = [
      user("explain fractions"),
      assistant(textOf(first)),
      user("Repair: reply again as JSON."),
    ];
    const repaired = await run(agents, request(repair), "thread-repair");
    // The fixture answers only from its second turn on, so a valid reply here proves the session was kept.
    expect(answerOf(repaired).echoed).toContain("Repair: reply again as JSON.");
    expect(repaired.at(-1)).toEqual({ type: "finish", reason: "stop" });
  });
});

describe("session reuse and invalidation", () => {
  it("sends only the new turn when the session of a thread is reused", async () => {
    const agents = compose(acpGateway("echo"));
    const first = await run(agents, request([user("first question")]), "thread-delta");
    const second = [user("first question"), assistant("ack-1"), user("second question")];
    const echoed = answerOf(await run(agents, request(second), "thread-delta")).echoed;
    expect(echoed).toContain("second question");
    expect(echoed).not.toContain("first question");
    expect(echoed).not.toContain("Answer as JSON.");
    expect(answerOf(first).echoed).toContain("first question");
  });

  it("starts a new session with the restore notice after the agent process exits", async () => {
    const agents = compose(acpGateway("crash-after-first"));
    const first = await run(agents, request([user("first question")]), "thread-crash");
    expect(first.at(-1)).toEqual({ type: "finish", reason: "stop" });

    const crashed = await run(
      agents,
      request([user("first question"), assistant(textOf(first)), user("second question")]),
      "thread-crash",
    );
    expect(crashed.at(-1)).toMatchObject({ type: "error" });

    const resumed = await run(
      agents,
      request([user("first question"), assistant(textOf(first)), user("third question")]),
      "thread-crash",
    );
    const echoed = answerOf(resumed).echoed;
    expect(echoed).toContain("was reset");
    expect(echoed).toContain("third question");
    expect(resumed.at(-1)).toEqual({ type: "finish", reason: "stop" });
  });
});

describe("cancel", () => {
  it("reports a turn the caller aborts as aborted", async () => {
    const agents = compose(acpGateway("cancel"));
    const controller = new AbortController();
    const events: ProviderEvent[] = [];
    const stream = providerOf(agents).stream(
      request([user("long task")], false),
      controller.signal,
      { sessionId: "thread-cancel" },
    );
    for await (const event of stream) {
      events.push(event);
      if (event.type === "text-delta") controller.abort();
    }
    expect(textOf(events)).toContain("working");
    expect(events.at(-1)).toEqual({ type: "finish", reason: "aborted" });
  });
});

describe("catalog and directory", () => {
  it("adds agent models that the registry accepts", () => {
    const registry = createModelRegistry(withAgentModels(buildCatalog({ profile: "default" })));
    if (!registry.ok) throw new Error(registry.error.join("; "));
    expect(registry.value.catalog.models.map((model) => model.id)).toContain("agent-claude-code");
  });

  it("lists every supported agent from detection", async () => {
    const agents = compose(acpGateway("echo"));
    const items = await agents.directory.list();
    expect(items.map((item) => item.id).sort()).toEqual([
      "claude-code",
      "codex",
      "copilot",
      "gemini",
    ]);
    expect(items.every((item) => item.name === "Fixture agent")).toBe(true);
  });
});
