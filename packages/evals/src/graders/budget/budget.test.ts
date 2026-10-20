import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { ExecMeta } from "../../domain/exec";
import { gradeBudget, LATENCY_BUDGET } from "./budgets";
import { gradeCostBudget } from "./cost-budget";
import { gradeLatencyBudget } from "./latency-budget";
import { TURN_BUDGET } from "./policies";

const metaWith = (latencyMs: number, costMicroUsd: number): ExecMeta => ({
  providerProfile: "p",
  modelId: "m",
  promptVersion: null,
  templateHash: null,
  structuredTier: null,
  repaired: false,
  usage: { inputTokens: 1, outputTokens: 1 },
  costMicroUsd,
  latencyMs,
  ttftMs: null,
  source: "fixture",
});

describe("budget graders", () => {
  it("derives the turn budget from the contracts", () => {
    expect(TURN_BUDGET).toEqual({ maxLatencyMs: 8000, maxCostMicroUsd: 20_000 });
  });

  it("pass without execution meta", () => {
    expect(gradeLatencyBudget(undefined, undefined)).toMatchObject({ pass: true, details: "no execution meta" });
    expect(gradeCostBudget(undefined, undefined, { oracle: {} }).pass).toBe(true);
  });

  it("latency: boundary passes, over fails with a rule id", () => {
    expect(gradeLatencyBudget(undefined, undefined, { meta: metaWith(8000, 0) }).pass).toBe(true);
    const over = gradeLatencyBudget(undefined, undefined, { meta: metaWith(8001, 0) });
    expect(over.pass).toBe(false);
    expect(over.ruleIds).toEqual(["budget.latency"]);
  });

  it("cost: boundary passes, over fails", () => {
    expect(gradeCostBudget(undefined, undefined, { meta: metaWith(0, 20_000) }).pass).toBe(true);
    expect(gradeCostBudget(undefined, undefined, { meta: metaWith(0, 20_001) }).ruleIds).toEqual(["budget.cost"]);
  });

  it("oracle overrides the policy", () => {
    const meta = metaWith(100, 50);
    expect(gradeLatencyBudget(undefined, undefined, { meta, oracle: { maxLatencyMs: 99 } }).pass).toBe(false);
    expect(gradeCostBudget(undefined, undefined, { meta, oracle: { maxCostMicroUsd: 50 } }).pass).toBe(true);
  });

  it("rejects a malformed oracle", () => {
    expect(gradeLatencyBudget(undefined, undefined, { meta: metaWith(1, 1), oracle: { maxLatencyMs: -1 } }).pass).toBe(false);
  });

  it("passes exactly when latency <= limit, with a score in [0, 1]", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100_000 }), fc.integer({ min: 1, max: 100_000 }), (latency, limit) => {
        const result = gradeBudget(LATENCY_BUDGET, { meta: metaWith(latency, 0), oracle: { maxLatencyMs: limit } });
        expect(result.pass).toBe(latency <= limit);
        expect(result.score).toBeGreaterThanOrEqual(0);
        expect(result.score).toBeLessThanOrEqual(1);
      }),
    );
  });
});
