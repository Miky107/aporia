import { describe, expect, it } from "vitest";
import { ZERO_USAGE } from "../domain/usage.js";
import { createMemoryResponseCache } from "../cache/memory-response-cache.js";
import { createMemoryLedger } from "../cost/ledger.js";
import { createMemoryInvocationStore } from "../record/memory-invocations.js";
import { noopTracer } from "../trace/tracers.js";
import { usage } from "../testing/index.js";
import { DEFAULT_POLICY, resolveDeps } from "./defaults.js";
import { addAttempt, newProgress } from "./progress.js";
import { replayEvents, reuseOutput } from "./replay.js";
import { systemClock } from "./system-clock.js";
import { buildRegistry, DocSchema, docTask, textTask } from "./test-fixtures.js";
import { z } from "zod";

describe("resolveDeps", () => {
  it("fills defaults and merges a partial policy", () => {
    const d = resolveDeps({ registry: buildRegistry(), providers: new Map(), policy: { stallFailoverMs: 5 } });
    expect(d.policy).toEqual({ ...DEFAULT_POLICY, stallFailoverMs: 5 });
    expect(d.clock).toBe(systemClock);
    expect(d.tracer).toBe(noopTracer);
    expect(d.encodeUntrusted("raw")).toBe("raw");
  });

  it("generates unique default ids and keeps injected collaborators", () => {
    const ledger = createMemoryLedger();
    const cache = createMemoryResponseCache();
    const invocations = createMemoryInvocationStore();
    const d = resolveDeps({ registry: buildRegistry(), providers: new Map(), ledger, cache, invocations, newId: () => "fixed" });
    expect([d.ledger, d.cache, d.invocations, d.newId()]).toEqual([ledger, cache, invocations, "fixed"]);
    const e = resolveDeps({ registry: buildRegistry(), providers: new Map() });
    expect(e.newId()).not.toBe(e.newId());
    expect(e.newId()).toMatch(/^inv_/);
  });
});

describe("systemClock", () => {
  it("reports wall time and sleeps", async () => {
    expect(Math.abs(systemClock.now() - Date.now())).toBeLessThan(50);
    expect(await systemClock.sleep(1)).toBe("elapsed");
  });

  it("wakes immediately when aborted before or during the sleep", async () => {
    const pre = new AbortController();
    pre.abort();
    expect(await systemClock.sleep(10_000, pre.signal)).toBe("aborted");
    const during = new AbortController();
    const pending = systemClock.sleep(10_000, during.signal);
    during.abort();
    expect(await pending).toBe("aborted");
  });
});

describe("progress", () => {
  it("accumulates attempts, usage and cost", () => {
    const p = newProgress(5, 1);
    const base = { modelId: "m", strategy: "text", outcome: "ok", latencyMs: 1, committed: true } as const;
    addAttempt(p, { ...base, n: 1, usage: usage(1, 2), costMicroUsd: 3 });
    addAttempt(p, { ...base, n: 2, usage: usage(10, 20), costMicroUsd: 4 });
    expect(p.attempts).toHaveLength(2);
    expect(p.costMicroUsd).toBe(7);
    expect(p.usage.input.noCache).toBe(11);
    expect(newProgress(5, 1).usage).toBe(ZERO_USAGE);
  });
});

describe("reuseOutput", () => {
  it("accepts strings for text tasks only", () => {
    expect(reuseOutput(textTask().output, "x")).toEqual({ value: "x" });
    expect(reuseOutput(textTask().output, 1)).toBeUndefined();
  });

  it("re-validates structured output against the current schema", () => {
    expect(reuseOutput(docTask().output, { title: "t", items: [] })).toEqual({ value: { title: "t", items: [] } });
    expect(reuseOutput(docTask().output, { title: 1 })).toBeUndefined();
    expect(DocSchema.safeParse({}).success).toBe(false);
    expect(z.string().safeParse(1).success).toBe(false);
  });

  it("replayEvents is the identity on replayable events", () => {
    const events = [{ type: "text", text: "a" }] as const;
    expect(replayEvents(events)).toBe(events);
  });
});
