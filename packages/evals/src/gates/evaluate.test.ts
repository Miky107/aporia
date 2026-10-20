import { describe, expect, it } from "vitest";
import type { Aggregate, Tally } from "../aggregate/aggregate";
import { createHistogram } from "../aggregate/histogram";
import { SuiteSchema, type Suite } from "../suites/schema";
import { evaluateSuite } from "./evaluate";
import type { GateCheck, GateOutcome } from "./types";

function suite(overrides: Record<string, unknown> = {}): Suite {
  return SuiteSchema.parse({ id: "s.one", owner: "me", critical: false, gate: "pr", ...overrides });
}

function aggregate(overrides: Partial<Aggregate> = {}): Aggregate {
  return {
    n: 4,
    passed: 3,
    graders: new Map<string, Tally>([["schema", { pass: 3, fail: 1, score: 3 }]]),
    tags: new Map<string, Tally>(),
    tasks: new Map<string, Tally>(),
    expectKeys: new Map<string, Tally>(),
    observed: new Map<string, Tally>(),
    latencyMs: createHistogram(),
    costMicroUsd: { sum: 0, max: 0 },
    primitives: new Set<string>(),
    interactions: new Set<string>(),
    ...overrides,
  };
}

function check(outcome: GateOutcome, metric: string): GateCheck {
  const found = outcome.checks.find((candidate) => candidate.metric === metric);
  if (found === undefined) {
    throw new Error(`no check for ${metric}`);
  }
  return found;
}

describe("evaluateSuite", () => {
  it("passes with only the cases check when there are no thresholds", () => {
    const outcome = evaluateSuite(suite(), aggregate());
    expect(outcome).toMatchObject({ suiteId: "s.one", pass: true, cases: 4 });
    expect(outcome.checks.map((c) => c.metric)).toEqual(["cases"]);
  });

  it("fails an empty aggregate on the cases check", () => {
    const outcome = evaluateSuite(suite(), aggregate({ n: 0, passed: 0, graders: new Map() }));
    expect(outcome.pass).toBe(false);
    expect(check(outcome, "cases").reason).toBe("ran 0 cases, need 1");
  });

  it("fails an empty aggregate even when minCases is 0", () => {
    expect(evaluateSuite(suite({ minCases: 0 }), aggregate({ n: 0, passed: 0 })).pass).toBe(false);
  });

  it("enforces minCases", () => {
    expect(evaluateSuite(suite({ minCases: 5 }), aggregate()).pass).toBe(false);
    expect(evaluateSuite(suite({ minCases: 4 }), aggregate()).pass).toBe(true);
  });

  it.each([
    [">= passes", { overall: 0.75 }, true],
    [">= fails", { overall: 0.8 }, false],
    ["<= passes", { overall: { op: "<=", value: 0.75 } }, true],
    ["<= fails", { overall: { op: "<=", value: 0.7 } }, false],
    ["== passes", { overall: { op: "==", value: 0.75 } }, true],
    ["== fails", { overall: { op: "==", value: 0.5 } }, false],
    ["within passes", { overall: { op: "within", value: 0.8, tolerance: 0.1 } }, true],
    ["within fails", { overall: { op: "within", value: 0.5, tolerance: 0.1 } }, false],
  ])("threshold %s", (_name, threshold, expected) => {
    const outcome = evaluateSuite(suite({ threshold }), aggregate());
    expect(check(outcome, "overall").pass).toBe(expected);
    expect(outcome.pass).toBe(expected);
  });

  it("explains a failed threshold with actual and bound", () => {
    const failed = check(evaluateSuite(suite({ threshold: { overall: 0.9 } }), aggregate()), "overall");
    expect(failed.actual).toBe(0.75);
    expect(failed.reason).toBe("0.7500 is not >= 0.9");
  });

});

describe("evaluateSuite unmeasured and required", () => {
  it("fails an unmeasured metric with 'no case measured this metric'", () => {
    const failed = check(evaluateSuite(suite({ threshold: { "grader:absent": 0.5 } }), aggregate()), "grader:absent");
    expect(failed).toMatchObject({ pass: false, actual: undefined, reason: "no case measured this metric" });
  });

  it("fails an unknown metric", () => {
    const failed = check(evaluateSuite(suite({ threshold: { bogus: 1 } }), aggregate()), "bogus");
    expect(failed).toMatchObject({ pass: false, reason: "unknown metric bogus" });
  });

  it("passes a required grader that ran and fails one that did not", () => {
    const outcome = evaluateSuite(suite({ requiredGraders: ["schema", "leak"] }), aggregate());
    expect(check(outcome, "required:schema")).toMatchObject({ pass: true, actual: 4 });
    expect(check(outcome, "required:leak")).toMatchObject({ pass: false, actual: 0, reason: "required grader leak never ran" });
    expect(outcome.pass).toBe(false);
  });

  it("fails if any one check fails", () => {
    const outcome = evaluateSuite(suite({ threshold: { overall: 0.5, "grader:schema": 0.99 } }), aggregate());
    expect(check(outcome, "overall").pass).toBe(true);
    expect(check(outcome, "grader:schema").pass).toBe(false);
    expect(outcome.pass).toBe(false);
  });

  it("treats _max bare numbers as upper bounds", () => {
    const withCost = aggregate({ costMicroUsd: { sum: 50, max: 50 } });
    expect(evaluateSuite(suite({ threshold: { cost_total_micro_usd_max: 100 } }), withCost).pass).toBe(true);
    expect(evaluateSuite(suite({ threshold: { cost_total_micro_usd_max: 10 } }), withCost).pass).toBe(false);
  });
});
