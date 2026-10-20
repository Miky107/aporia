import { describe, expect, it } from "vitest";
import type { Pricing } from "../registry/catalog-schema.js";
import { estimateCostMicroUsd, withinBudget, type GuardInput } from "./guard.js";

const pricing: Pricing = { currency: "USD", inputPerMTok: 3_000_000, outputPerMTok: 15_000_000, cacheReadPerMTok: 0, cacheWritePerMTok: 0 };

describe("estimateCostMicroUsd", () => {
  it("reserves input and the full output cap, rounded up", () => {
    expect(estimateCostMicroUsd(pricing, 1000, 100)).toBe(4500);
    expect(estimateCostMicroUsd({ ...pricing, inputPerMTok: 300_000 }, 1, 0)).toBe(1);
  });

  it("treats null prices as free", () => {
    expect(estimateCostMicroUsd({ ...pricing, inputPerMTok: null, outputPerMTok: null }, 1e6, 1e6)).toBe(0);
  });
});

const guard = (over: Partial<GuardInput> = {}, view: Partial<GuardInput["view"]> = {}): GuardInput => ({
  view: { limitMicroUsd: 1000, spentMicroUsd: 0, reservedMicroUsd: 0, ...view },
  invocationSpentMicroUsd: 0,
  estimateMicroUsd: 0,
  hardStopAt: 1,
  enforce: true,
  ...over,
});

describe("withinBudget", () => {
  it("allows spend up to and including the limit", () => {
    expect(withinBudget(guard({ estimateMicroUsd: 1000 }))).toBe(true);
    expect(withinBudget(guard({ estimateMicroUsd: 1001 }))).toBe(false);
  });

  it("sums spent, reserved, in-flight invocation spend and the estimate", () => {
    const view = { spentMicroUsd: 400, reservedMicroUsd: 300 };
    expect(withinBudget(guard({ invocationSpentMicroUsd: 200, estimateMicroUsd: 100 }, view))).toBe(true);
    expect(withinBudget(guard({ invocationSpentMicroUsd: 200, estimateMicroUsd: 101 }, view))).toBe(false);
  });

  it("scales the limit by hardStopAt", () => {
    expect(withinBudget(guard({ hardStopAt: 0.5, estimateMicroUsd: 500 }))).toBe(true);
    expect(withinBudget(guard({ hardStopAt: 0.5, estimateMicroUsd: 501 }))).toBe(false);
    expect(withinBudget(guard({ hardStopAt: 1.2, estimateMicroUsd: 1200 }))).toBe(true);
  });

  it("never blocks when the budget is unlimited", () => {
    expect(withinBudget(guard({ estimateMicroUsd: 1e12 }, { limitMicroUsd: null }))).toBe(true);
  });

  it("never blocks when not enforcing (BYOK)", () => {
    expect(withinBudget(guard({ enforce: false, estimateMicroUsd: 1e12 }))).toBe(true);
  });

  it("blocks everything on a zero limit unless the estimate is zero", () => {
    expect(withinBudget(guard({}, { limitMicroUsd: 0 }))).toBe(true);
    expect(withinBudget(guard({ estimateMicroUsd: 1 }, { limitMicroUsd: 0 }))).toBe(false);
  });
});
