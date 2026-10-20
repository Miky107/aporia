import { describe, expect, it } from "vitest";
import { passesGate, summarize } from "./summary";
import type { CheckResult, RunReport } from "./types";

const result = (pass: boolean): CheckResult => ({ id: "x", pass, score: pass ? 1 : 0, details: "" });
const report = (passes: boolean[]): RunReport => ({ level: "l1", results: passes.map(result), notes: [] });

describe("summarize", () => {
  it("counts passed and failed checks", () => {
    expect(summarize(report([true, true, false, true]))).toEqual({
      total: 4,
      passed: 3,
      failed: 1,
      passRate: 0.75,
    });
  });

  it("gives an empty run a pass rate of 0 so it can never pass a gate", () => {
    expect(summarize(report([])).passRate).toBe(0);
    expect(passesGate(report([]), 0)).toBe(false);
  });
});

describe("passesGate", () => {
  it("passes when the pass rate reaches the threshold", () => {
    expect(passesGate(report([true, false]), 0.5)).toBe(true);
    expect(passesGate(report([true, false]), 0.6)).toBe(false);
  });

  it("requires every check when the threshold is 1", () => {
    expect(passesGate(report([true, true, false]), 1)).toBe(false);
    expect(passesGate(report([true, true]), 1)).toBe(true);
  });
});
