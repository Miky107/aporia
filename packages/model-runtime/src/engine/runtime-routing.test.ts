import { describe, expect, it } from "vitest";
import { errorOf, failAttempt, textAttempt, type AttemptScript } from "../testing/index.js";
import { makeEntry } from "../registry/test-fixtures.js";
import type { ModelProvider } from "../ports/model-provider.js";
import {
  block,
  createHarness,
  ctxOf,
  docTask,
  expectSingleFinalDone,
  textTask,
  typesOf,
} from "./test-fixtures.js";

const OK = textAttempt(["fine"]);
const fail = (kind: Parameters<typeof errorOf>[0]): readonly AttemptScript[] => [
  failAttempt(errorOf(kind)),
];

describe("fallback ladder", () => {
  it("walks same-tier then tier-down candidates (give-up ends the default ladder), emitting fallback events and the degraded flag", async () => {
    const h = createHarness({ scripts: { pa: fail("auth"), pb: fail("quota"), pc: [OK] } });
    const events = await h.events(textTask());
    const fallbacks = events.filter((e) => e.type === "fallback");
    expect(fallbacks).toEqual([
      { type: "fallback", reason: "auth", toModelId: "A2" },
      { type: "fallback", reason: "quota", toModelId: "I1" },
    ]);
    const result = expectSingleFinalDone(events);
    expect(result.ok && result.degraded).toBe(true);
    expect(result.invocation.modelId).toBe("I1");
    expect(result.invocation.degraded).toBe(true);
    expect(result.invocation.attempts.map((a) => a.n)).toEqual([1, 2, 3]);
  });

  it("reaches the economy tier with a ladder that tiers down twice", async () => {
    const ladder = [
      { kind: "same-tier", providers: "untried" },
      { kind: "tier-down", degraded: true },
      { kind: "tier-down", degraded: true },
    ] as const;
    const h = createHarness({
      scripts: { pa: fail("auth"), pb: fail("auth"), pc: fail("auth"), pd: [OK] },
      policy: { ladder },
    });
    const result = await h.run(textTask());
    expect(result.invocation.modelId).toBe("E1");
    expect(result.ok && result.degraded).toBe(true);
  });

  it("is not degraded when a same-tier candidate succeeds", async () => {
    const h = createHarness({ scripts: { pa: fail("auth"), pb: [OK] } });
    const result = await h.run(textTask());
    expect(result.ok && result.degraded).toBe(false);
  });

  it("skips candidates whose provider is not wired", async () => {
    const h = createHarness({ scripts: { pb: [OK] }, unwired: ["pa"] });
    const events = await h.events(textTask());
    expect(events).toContainEqual({ type: "fallback", reason: "invalid_request", toModelId: "A2" });
    expect(h.providers.pa.calls).toBe(0);
    expect(expectSingleFinalDone(events).ok).toBe(true);
  });

  it("skips models without an allowed structured strategy", async () => {
    const bare = makeEntry("x").features;
    const features = {
      ...bare,
      structuredOutput: { jsonSchema: "none", jsonObject: false },
      tools: { calling: false, forcedChoice: false },
    } as const;
    const h = createHarness({ entry: { features } });
    const result = await h.run(docTask());
    expect(!result.ok && result.error.kind).toBe("provider_unavailable");
    expect(!result.ok && result.error.causes.map((c) => c.kind)).toEqual([
      "invalid_request",
      "invalid_request",
      "invalid_request",
    ]);
  });
});

describe("exhaustion classification", () => {
  it("provider_unavailable when every candidate fails", async () => {
    const h = createHarness({
      scripts: { pa: fail("auth"), pb: fail("auth"), pc: fail("auth"), pd: fail("auth") },
    });
    const result = await h.run(textTask());
    expect(!result.ok && result.error.kind).toBe("provider_unavailable");
    expect(!result.ok && result.error.causes).toHaveLength(3);
    expect(!result.ok && result.committed).toBe(false);
  });

  it("context_overflow when every cause is context_overflow", async () => {
    const h = createHarness({
      scripts: {
        pa: fail("context_overflow"),
        pb: fail("context_overflow"),
        pc: fail("context_overflow"),
        pd: fail("context_overflow"),
      },
    });
    const result = await h.run(textTask());
    expect(!result.ok && result.error.kind).toBe("context_overflow");
  });

  it("no_route when no model offers the needed capabilities", async () => {
    const h = createHarness();
    const result = await h.run(textTask({ needs: ["vision"] }));
    expect(!result.ok && result.error.kind).toBe("no_route");
    expect(result.invocation.modelId).toBe("none");
    expect(result.invocation.requestHash).toBe("0".repeat(64));
  });

  it("budget_exhausted when the cloud budget blocks every candidate before any attempt", async () => {
    const h = createHarness({ scripts: { pa: [OK] } });
    const ctx = ctxOf({
      tenancy: {
        mode: "cloud",
        privacy: "cloud",
        budget: { limitMicroUsd: 1, spentMicroUsd: 0, reservedMicroUsd: 0 },
      },
    });
    const events = await h.events(textTask(), ctx);
    const result = expectSingleFinalDone(events);
    expect(!result.ok && result.error.kind).toBe("budget_exhausted");
    expect(events).toContainEqual({ type: "fallback", reason: "quota", toModelId: "A2" });
    expect(h.providers.pa.calls).toBe(0);
  });

  it("does not enforce budgets for byok tenancy", async () => {
    const h = createHarness({ scripts: { pa: [OK] } });
    const ctx = ctxOf({
      tenancy: {
        mode: "byok",
        privacy: "cloud",
        budget: { limitMicroUsd: 1, spentMicroUsd: 5, reservedMicroUsd: 0 },
      },
    });
    expect((await h.run(textTask(), ctx)).ok).toBe(true);
  });
});

describe("idempotency and recorded mode", () => {
  it("replays a stored result for the same key without calling the provider", async () => {
    const h = createHarness({ scripts: { pa: [textAttempt(["a", "b"]), textAttempt(["other"])] } });
    const first = await h.run(textTask());
    const events = await h.events(textTask());
    expect(typesOf(events)).toEqual(["text", "text", "done"]);
    const replayed = expectSingleFinalDone(events);
    expect(replayed.ok && replayed.output).toBe("ab");
    expect(replayed.invocation.invocationId).toBe(first.invocation.invocationId);
    expect(h.providers.pa.calls).toBe(1);
  });

  it("calls the provider again for another turn or another input", async () => {
    const h = createHarness({ scripts: { pa: [OK, OK, OK] } });
    await h.run(textTask());
    await h.run(textTask(), ctxOf({ turnId: "t2" }));
    await h.run(textTask(), ctxOf(), { q: "different" });
    expect(h.providers.pa.calls).toBe(3);
  });

  it("recorded mode: hit by input hash across turns, miss is no_route", async () => {
    const h = createHarness({ scripts: { pa: [OK] } });
    const miss = await h.run(textTask(), ctxOf({ aiMode: "recorded" }));
    expect(!miss.ok && miss.error.kind).toBe("no_route");
    expect(!miss.ok && miss.error.causes[0]?.message).toContain("no recording");
    await h.run(textTask());
    const hit = await h.run(textTask(), ctxOf({ aiMode: "recorded", turnId: "other-turn" }));
    expect(hit.ok && hit.output).toBe("fine");
    expect(h.providers.pa.calls).toBe(1);
  });

  it("treats a stored output that no longer matches the schema as a miss", async () => {
    const h = createHarness({ scripts: { pa: [OK] } });
    await h.run(textTask());
    const [stored] = h.invocations.all();
    if (!stored) throw new Error("nothing stored");
    await h.invocations.save({ ...stored, output: 42 });
    const result = await h.run(textTask(), ctxOf({ aiMode: "recorded" }));
    expect(result.ok).toBe(false);
  });
});

describe("response cache", () => {
  const cached = (): ReturnType<typeof textTask> => textTask({ cache: "by-hash" });

  it("serves by-hash hits from the cache, replaying events, without the provider", async () => {
    const h = createHarness({ scripts: { pa: [textAttempt(["x", "y"])] } });
    await h.run(cached());
    const events = await h.events(cached(), ctxOf({ turnId: "t2" }));
    expect(typesOf(events)).toEqual(["text", "text", "done"]);
    const result = expectSingleFinalDone(events);
    expect(result.ok && result.cached).toBe(true);
    expect(result.invocation.cached).toBe(true);
    expect(result.invocation.modelVersion).toBe("scripted-1");
    expect(h.providers.pa.calls).toBe(1);
  });

  it("does not cache tasks with cache: none", async () => {
    const h = createHarness({ scripts: { pa: [OK, OK] } });
    await h.run(textTask());
    await h.run(textTask(), ctxOf({ turnId: "t2" }));
    expect(h.providers.pa.calls).toBe(2);
  });

  it("cache-only mode serves a primed cache and never calls providers on a miss", async () => {
    const h = createHarness({ scripts: { pa: [OK] } });
    await h.run(cached());
    const hit = await h.run(cached(), ctxOf({ aiMode: "cache-only", turnId: "t2" }));
    expect(hit.ok && hit.cached).toBe(true);
    const miss = await h.run(cached(), ctxOf({ aiMode: "cache-only", turnId: "t3" }), {
      q: "unseen",
    });
    expect(!miss.ok && miss.error.kind).toBe("no_route");
    expect(h.providers.pa.calls).toBe(1);
  });
});

describe("context fitting and input validation", () => {
  it("trims the highest-priority-number blocks first when the estimate overflows the window", async () => {
    const features = { ...makeEntry("x").features, maxOutputTokens: 200 };
    const h = createHarness({ entry: { contextWindow: 400, features }, scripts: { pa: [OK] } });
    const assembled = { blocks: [block("b1", 1, 600), block("b2", 5, 600), block("b3", 9, 10)] };
    const result = await h.run(textTask(), ctxOf({ assembled }));
    expect(result.ok).toBe(true);
    expect(result.invocation.trimmedBlocks).toEqual(["b3", "b2"]);
    const sent = h.providers.pa.requests[0]?.system[0]?.text ?? "";
    expect(sent).toContain("b1:");
    expect(sent).not.toContain("b2:");
    expect(sent).not.toContain("b3:");
  });

  it("keeps all blocks when they fit", async () => {
    const h = createHarness({ scripts: { pa: [OK] } });
    const result = await h.run(textTask(), ctxOf({ assembled: { blocks: [block("b1", 1, 30)] } }));
    expect(result.invocation.trimmedBlocks).toEqual([]);
  });

  it("rejects input that fails the task schema with no_route and calls no provider", async () => {
    const h = createHarness({ scripts: { pa: [OK] } });
    const events = await h.events(textTask(), ctxOf(), { q: 5 } as unknown as { q: string });
    const result = expectSingleFinalDone(events);
    expect(!result.ok && result.error.kind).toBe("no_route");
    expect(!result.ok && result.error.causes[0]?.message).toContain("input rejected");
    expect(h.providers.pa.calls).toBe(0);
  });

  it("rejects a malformed template with no_route", async () => {
    const h = createHarness({ scripts: { pa: [OK] } });
    const result = await h.run(textTask({ sections: { system: "broken {{oops" } }));
    expect(!result.ok && result.error.kind).toBe("no_route");
    expect(!result.ok && result.error.causes[0]?.message).toContain("template rejected");
  });

  it("encodes untrusted template variables with the injected encoder", async () => {
    const h = createHarness({
      scripts: { pa: [OK] },
      deps: { encodeUntrusted: (t) => `<<${t}>>` },
    });
    await h.run(textTask());
    expect(h.providers.pa.requests[0]?.messages[0]?.text).toBe("<<hello>>");
  });
});

describe("unexpected exceptions", () => {
  const boom = (): never => {
    throw new Error("kaboom");
  };

  it("turns a throwing provider into a single final done", async () => {
    const throwing: ModelProvider = {
      id: "pa",
      adapter: { kind: "native", version: "1" },
      stream: boom,
    };
    const wrapped = createHarness({ deps: { providers: new Map([["pa", throwing]]) } });
    const events = await wrapped.events(textTask());
    const result = expectSingleFinalDone(events);
    expect(!result.ok && result.error.kind).toBe("provider_unavailable");
    expect(!result.ok && result.error.causes.at(-1)?.message).toContain("kaboom");
    expect(wrapped.tracer.spans.at(-1)?.status).toBe("error");
  });

  it("turns a failing invocation store into a single final done", async () => {
    const store = {
      findByIdempotencyKey: () => Promise.reject(new Error("db down")),
      findByInputHash: () => Promise.reject(new Error("db down")),
      save: () => Promise.reject(new Error("db down")),
    };
    const h = createHarness({ scripts: { pa: [OK] }, deps: { invocations: store } });
    const result = expectSingleFinalDone(await h.events(textTask()));
    expect(!result.ok && result.error.causes[0]?.message).toContain("db down");
  });

  it("keeps done last when the store fails after visible events were streamed", async () => {
    const store = {
      findByIdempotencyKey: () => Promise.resolve(undefined),
      findByInputHash: () => Promise.resolve(undefined),
      save: () => Promise.reject(new Error("write failed")),
    };
    const h = createHarness({
      scripts: { pa: [textAttempt(["a"])] },
      deps: { invocations: store },
    });
    const events = await h.events(textTask());
    expect(typesOf(events)).toEqual(["attempt", "text", "usage", "done"]);
    expect(expectSingleFinalDone(events).ok).toBe(false);
  });

  it("keeps the result when the tracer fails while ending the task span", async () => {
    const span = { setAttributes: () => undefined, startChild: () => span, end: boom };
    const h = createHarness({ scripts: { pa: [OK] }, deps: { tracer: { startSpan: () => span } } });
    const events = await h.events(textTask());
    expectSingleFinalDone(events);
  });

  it("run() rejects only when the runtime invariant is broken, never on provider failure", async () => {
    const h = createHarness({ scripts: { pa: [failAttempt(errorOf("auth"))] } });
    await expect(h.run(textTask())).resolves.toMatchObject({ ok: false });
  });
});
