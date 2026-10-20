import { describe, expect, it } from "vitest";
import { z } from "zod";
import { errorOf, failAttempt, fragments, jsonAttempt, textAttempt, usage, type AttemptScript } from "../testing/index.js";
import { createHarness, ctxOf, docTask, expectSingleFinalDone, textTask, typesOf } from "./test-fixtures.js";

const GOOD = '{"title":"T","items":["a","bb"]}';

describe("text success", () => {
  it("streams text deltas, usage, and a single final done", async () => {
    const h = createHarness({ scripts: { pa: [textAttempt(["he", "llo"], usage(10, 5))] } });
    const events = await h.events(textTask());
    expect(typesOf(events)).toEqual(["attempt", "text", "text", "usage", "done"]);
    const result = expectSingleFinalDone(events);
    expect(result.ok && result.output).toBe("hello");
    expect(result.ok && result.degraded).toBe(false);
    expect(result.invocation.costMicroUsd).toBe(20);
    expect(result.invocation.modelId).toBe("A1");
    expect(result.invocation.modelVersion).toBe("scripted-1");
    expect(result.invocation.adapter).toBe("scripted:1");
    expect(result.invocation.strategy).toBe("text");
  });

  it("records the invocation and first-token latency", async () => {
    const script: AttemptScript = [{ type: "delay", ms: 50 }, ...textAttempt(["ok"])];
    const h = createHarness({ scripts: { pa: [script] } });
    const result = await h.run(textTask());
    expect(result.invocation.firstTokenMs).toBe(50);
    expect(h.invocations.all()).toHaveLength(1);
    expect(result.invocation.latencyMs).toBe(50);
  });

  it("never exposes reasoning deltas and does not count them as first token", async () => {
    const script: AttemptScript = [
      { type: "start" },
      { type: "reasoning-delta", chars: 40 },
      { type: "delay", ms: 70 },
      { type: "reasoning-delta", chars: 10 },
      { type: "text-delta", text: "answer" },
      { type: "finish", reason: "stop" },
    ];
    const h = createHarness({ scripts: { pa: [script] } });
    const events = await h.events(textTask());
    expect(typesOf(events)).toEqual(["attempt", "text", "usage", "done"]);
    expect(expectSingleFinalDone(events).invocation.firstTokenMs).toBe(70);
  });

  it("ignores empty text deltas", async () => {
    const h = createHarness({ scripts: { pa: [textAttempt(["", "x", ""])] } });
    const events = await h.events(textTask());
    expect(events.filter((e) => e.type === "text")).toHaveLength(1);
  });
});

describe("structured success", () => {
  it("validates with Zod and emits partial events for closed subtrees", async () => {
    const h = createHarness({ scripts: { pa: [jsonAttempt(GOOD, 4)] } });
    const events = await h.events(docTask());
    const partials = events.flatMap((e) => (e.type === "partial" ? [e.pointer] : []));
    expect(partials).toEqual(["/title", "/items/0", "/items/1"]);
    const result = expectSingleFinalDone(events);
    expect(result.ok && result.output).toEqual({ title: "T", items: ["a", "bb"] });
    expect(result.invocation.strategy).toBe("json-schema-strict");
    expect(result.invocation.outputHash).toBeDefined();
  });

  it("accepts text-delta fragments for structured tasks too", async () => {
    const script: AttemptScript = [
      ...fragments(GOOD, 6).map((text) => ({ type: "text-delta", text }) as const),
      { type: "finish", reason: "stop" },
    ];
    const h = createHarness({ scripts: { pa: [script] } });
    const result = await h.run(docTask());
    expect(result.ok).toBe(true);
  });

  it("tolerates a code fence around the JSON", async () => {
    const h = createHarness({ scripts: { pa: [jsonAttempt("```json\n" + GOOD + "\n```", 9)] } });
    expect((await h.run(docTask())).ok).toBe(true);
  });

  it("withholds partials that fail their stream schema", async () => {
    const h = createHarness({ scripts: { pa: [jsonAttempt(GOOD, 3)] } });
    const events = await h.events(docTask({}, { "/items/*": z.string().min(2) }));
    const partials = events.flatMap((e) => (e.type === "partial" ? [e.pointer] : []));
    expect(partials).toEqual(["/title", "/items/1"]);
  });

  it("ignores json-delta events for plain text tasks", async () => {
    const script: AttemptScript = [{ type: "json-delta", text: "{}" }, { type: "text-delta", text: "t" }, { type: "finish", reason: "stop" }];
    const h = createHarness({ scripts: { pa: [script] } });
    const result = await h.run(textTask());
    expect(result.ok && result.output).toBe("t");
  });
});

describe("repair", () => {
  const BAD = '{"other":1}';

  it("repairs once on invalid output, then succeeds with the repair block in the request", async () => {
    const h = createHarness({ scripts: { pa: [jsonAttempt(BAD), jsonAttempt(GOOD)] } });
    const events = await h.events(docTask());
    expect(typesOf(events).filter((t) => t === "repair")).toHaveLength(1);
    const result = expectSingleFinalDone(events);
    expect(result.ok).toBe(true);
    expect(result.invocation.attempts.map((a) => a.outcome)).toEqual(["invalid_output", "ok"]);
    const repairBlock = h.providers.pa.requests[1]?.system.at(-1);
    expect(repairBlock?.text).toContain("did not satisfy the required schema");
    expect(h.providers.pa.requests[0]?.system.at(-1)?.text).not.toContain("did not satisfy");
  });

  it("does not repair a second time", async () => {
    const h = createHarness({ scripts: { pa: [jsonAttempt(BAD), jsonAttempt(BAD), jsonAttempt(GOOD)] } });
    const events = await h.events(docTask());
    const result = expectSingleFinalDone(events);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.kind).toBe("invalid_output");
    expect(typesOf(events).filter((t) => t === "repair")).toHaveLength(1);
    expect(h.providers.pa.calls).toBe(2);
    expect(h.providers.pb.calls).toBe(0);
  });

  it("treats finish:length on a schema task as non-repairable invalid_output", async () => {
    const script: AttemptScript = [{ type: "json-delta", text: '{"other"' }, { type: "finish", reason: "length" }];
    const h = createHarness({ scripts: { pa: [script, jsonAttempt(GOOD)] } });
    const events = await h.events(docTask());
    const result = expectSingleFinalDone(events);
    expect(!result.ok && result.error.kind).toBe("invalid_output");
    expect(typesOf(events)).not.toContain("repair");
    expect(h.providers.pa.calls).toBe(1);
  });

  it("does not repair after a visible partial was committed", async () => {
    const h = createHarness({ scripts: { pa: [jsonAttempt('{"title":"T","items":"nope"}'), jsonAttempt(GOOD)] } });
    const result = await h.run(docTask());
    expect(!result.ok && result.error.kind).toBe("invalid_output");
    expect(!result.ok && result.committed).toBe(true);
    expect(h.providers.pa.calls).toBe(1);
  });

  it("repairs when the invalid attempt only produced withheld partials", async () => {
    const h = createHarness({ scripts: { pa: [jsonAttempt('{"title":1,"items":[]}'), jsonAttempt(GOOD)] } });
    const result = await h.run(docTask({}, { "/title": z.string() }));
    expect(result.ok).toBe(true);
    expect(h.providers.pa.calls).toBe(2);
  });

  it("stops with invalid_output (no failover) when repair is disabled", async () => {
    const h = createHarness({
      scripts: { pa: [jsonAttempt("not json at all")], pb: [jsonAttempt(GOOD)] },
      policy: { repairMaxAttempts: 0 },
    });
    const result = await h.run(docTask());
    expect(!result.ok && result.error.kind).toBe("invalid_output");
    expect(h.providers.pb.calls).toBe(0);
  });
});

describe("ledger, usage and tracing", () => {
  it("records one ledger row and usage event per attempt, matching the invocation cost", async () => {
    const h = createHarness({ scripts: { pa: [jsonAttempt('{"other":1}', 7, usage(100, 10)), jsonAttempt(GOOD, 7, usage(200, 20))] } });
    const events = await h.events(docTask());
    const result = expectSingleFinalDone(events);
    const usages = events.flatMap((e) => (e.type === "usage" ? [e.costMicroUsd] : []));
    expect(usages).toEqual([120, 240]);
    expect(h.ledger.entries().map((e) => [e.attemptN, e.costMicroUsd])).toEqual([[1, 120], [2, 240]]);
    expect(h.ledger.totalMicroUsd()).toBe(result.invocation.costMicroUsd);
    expect(result.invocation.usage.input.noCache).toBe(300);
  });

  it("prefers provider-reported cost over computed pricing", async () => {
    const script: AttemptScript = [
      { type: "text-delta", text: "x" },
      { type: "usage", usage: usage(10, 5), reportedCostMicroUsd: 999 },
      { type: "finish", reason: "stop" },
    ];
    const h = createHarness({ scripts: { pa: [script] } });
    expect((await h.run(textTask())).invocation.costMicroUsd).toBe(999);
  });

  it("emits a task span with attempt children, ended ok", async () => {
    const h = createHarness({ scripts: { pa: [textAttempt(["hi"])] } });
    await h.run(textTask());
    const names = h.tracer.spans.map((s) => s.name);
    expect(names).toEqual(["ai.attempt", "ai.task.t.one"]);
    const attempt = h.tracer.spans[0];
    expect(attempt?.parent).toBe("ai.task.t.one");
    expect(attempt?.status).toBe("ok");
    expect(attempt?.attributes["aporia.committed"]).toBe(true);
    expect(attempt?.attributes["gen_ai.response.model"]).toBe("scripted-1");
    expect(h.tracer.spans[1]?.attributes["aporia.cost_micro_usd"]).toBe(20);
  });

  it("marks failing attempt and task spans as error and forwards traceparent", async () => {
    const h = createHarness({ scripts: { pa: [failAttempt(errorOf("auth"))] } });
    const result = await h.run(textTask(), { ...ctxOf(), traceparent: "00-abc-def-01" });
    expect(result.ok).toBe(false);
    const attempt = h.tracer.spans[0];
    const task = h.tracer.spans.at(-1);
    expect(attempt?.status).toBe("error");
    expect(attempt?.attributes["aporia.error_kind"]).toBe("auth");
    expect(task?.status).toBe("error");
    expect(task?.traceparent).toBe("00-abc-def-01");
  });
});
