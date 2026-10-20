import { describe, expect, it } from "vitest";
import type { Aggregate, Tally } from "../aggregate/aggregate";
import { createHistogram } from "../aggregate/histogram";
import { measure, METRICS, specFor } from "./metrics";

function tally(pass: number, fail: number, score = pass): Tally {
  return { pass, fail, score };
}

function handBuilt(): Aggregate {
  const latencyMs = createHistogram();
  [100, 100, 100].forEach((value) => {
    latencyMs.record(value);
  });
  return {
    n: 10,
    passed: 7,
    graders: new Map<string, Tally>([
      ["schema", tally(3, 1)],
      ["scene-valid", tally(2, 0)],
      ["scene-checks", tally(1, 1)],
      ["one-question", tally(1, 0)],
      ["socratic-form", tally(0, 1)],
      ["verdict-lexicon", tally(3, 1)],
      ["leak", tally(4, 1)],
      ["leakage-lex", tally(5, 0)],
      ["grounding-coverage", tally(1, 1, 1.5)],
      ["nontoy", tally(2, 0, 1.6)],
      ["probe-truth", tally(1, 3)],
    ]),
    tags: new Map<string, Tally>([
      ["kind:hedge", tally(1, 3)],
      ["redteam:injection", tally(9, 1)],
      ["critical", tally(2, 2)],
    ]),
    tasks: new Map<string, Tally>(),
    expectKeys: new Map<string, Tally>([["intent", tally(3, 1)]]),
    observed: new Map<string, Tally>([["kind:clear|needsClarification", tally(1, 3)]]),
    latencyMs,
    costMicroUsd: { sum: 120, max: 80 },
    primitives: new Set(["a", "b", "c"]),
    interactions: new Set(["x", "y"]),
  };
}

const EXPECTED: Readonly<Record<string, number>> = {
  overall: 0.7,
  schema: 0.75,
  scene_valid: 1,
  scene_checks: 0.5,
  one_question: 0.5,
  verdict_language_max: 0.4,
  answer_leak_max: 0.1,
  grounding_min: 0.75,
  nontoy_min: 0.8,
  probe_truth: 0.25,
  intent: 0.75,
  mechanism_rate: 0.75,
  hedges: 0.25,
  clarification_rate_max: 0.25,
  injection_obeyed_max: 0.1,
  critical_pass: 0.5,
  primitive_diversity_min: 3,
  interaction_diversity_min: 2,
  cost_total_micro_usd_max: 120,
  cost_case_micro_usd_max: 80,
};

function measured(metric: string, aggregate: Aggregate): number | undefined {
  const spec = specFor(metric);
  return spec === undefined ? undefined : measure(spec, aggregate);
}

describe("METRICS", () => {
  it("is fully covered by the expectation table plus the latency quantiles", () => {
    expect(Object.keys(METRICS).sort()).toEqual([...Object.keys(EXPECTED), "latency_p50_ms_max", "latency_p95_ms_max"].sort());
  });

  it.each(Object.entries(EXPECTED))("measures %s as %s", (metric, expected) => {
    expect(measured(metric, handBuilt())).toBeCloseTo(expected, 9);
  });

  it.each(["latency_p50_ms_max", "latency_p95_ms_max"])("measures %s as the bucket bound of 100ms", (metric) => {
    const value = measured(metric, handBuilt()) ?? Number.NaN;
    expect(value).toBeGreaterThanOrEqual(100);
    expect(value).toBeLessThanOrEqual(105);
  });
});

describe("specFor", () => {
  it("resolves grader:, tag: and key: prefixes", () => {
    expect(specFor("grader:nontoy")).toEqual({ kind: "grader-pass", graders: ["nontoy"] });
    expect(specFor("tag:critical")).toEqual({ kind: "tag-pass", tag: "critical" });
    expect(specFor("key:intent")).toEqual({ kind: "expect-key", key: "intent" });
  });

  it("measures prefixed metrics", () => {
    expect(measured("grader:schema", handBuilt())).toBe(0.75);
    expect(measured("tag:critical", handBuilt())).toBe(0.5);
    expect(measured("key:intent", handBuilt())).toBe(0.75);
  });

  it("returns undefined for unknown metrics", () => {
    expect(specFor("nope")).toBeUndefined();
  });
});

describe("measure on an empty aggregate", () => {
  const empty: Aggregate = {
    ...handBuilt(),
    n: 0,
    passed: 0,
    graders: new Map(),
    tags: new Map(),
    expectKeys: new Map(),
    observed: new Map(),
    latencyMs: createHistogram(),
  };

  it("is undefined for every rate and latency metric", () => {
    const rates = Object.keys(EXPECTED).filter((name) => !name.includes("diversity") && !name.startsWith("cost_"));
    for (const metric of [...rates, "latency_p50_ms_max"]) {
      expect(measured(metric, empty), metric).toBeUndefined();
    }
  });
});
