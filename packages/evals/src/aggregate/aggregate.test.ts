import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { ExecMeta } from "../domain/exec";
import type { CheckResult } from "../report/types";
import { createAggregator, type Aggregate } from "./aggregate";

function meta(latencyMs: number, costMicroUsd: number): ExecMeta {
  return {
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
  };
}

function result(overrides: Partial<CheckResult> = {}): CheckResult {
  return { id: "c", pass: true, score: 1, details: "ok", ...overrides };
}

function aggregateOf(results: readonly CheckResult[]): Aggregate {
  const aggregator = createAggregator();
  for (const item of results) {
    aggregator.add(item);
  }
  return aggregator.view;
}

const resultArb: fc.Arbitrary<CheckResult> = fc.record({
  id: fc.string(),
  pass: fc.boolean(),
  score: fc.double({ min: 0, max: 1, noNaN: true }),
  details: fc.constant(""),
  tags: fc.uniqueArray(fc.constantFrom("a", "b", "c"), { maxLength: 3 }),
});

describe("createAggregator", () => {
  it("starts empty", () => {
    const view = aggregateOf([]);
    expect(view.n).toBe(0);
    expect(view.passed).toBe(0);
    expect(view.tags.size).toBe(0);
    expect(view.latencyMs.count).toBe(0);
    expect(view.costMicroUsd).toEqual({ sum: 0, max: 0 });
  });

  it("counts n and passed incrementally", () => {
    fc.assert(
      fc.property(fc.array(resultArb, { maxLength: 50 }), (results) => {
        const aggregator = createAggregator();
        results.forEach((item, i) => {
          aggregator.add(item);
          expect(aggregator.view.n).toBe(i + 1);
          expect(aggregator.view.passed).toBe(results.slice(0, i + 1).filter((r) => r.pass).length);
        });
      }),
    );
  });

  it("tallies pass, fail and score per tag", () => {
    fc.assert(
      fc.property(fc.array(resultArb, { maxLength: 50 }), (results) => {
        const view = aggregateOf(results);
        for (const tag of ["a", "b", "c"]) {
          const carrying = results.filter((r) => r.tags?.includes(tag) === true);
          const tally = view.tags.get(tag);
          expect(tally?.pass ?? 0).toBe(carrying.filter((r) => r.pass).length);
          expect(tally?.fail ?? 0).toBe(carrying.filter((r) => !r.pass).length);
        }
      }),
    );
  });

  it("counts a duplicated tag on one case once per occurrence", () => {
    const view = aggregateOf([result({ tags: ["x", "x"] })]);
    expect(view.tags.get("x")).toEqual({ pass: 2, fail: 0, score: 2 });
  });

});

describe("createAggregator dimensions", () => {
  it("tallies tasks, graders and expect keys", () => {
    const view = aggregateOf([
      result({
        task: "t1",
        expectKeys: ["intent"],
        graders: [
          { id: "schema", pass: true, score: 1 },
          { id: "leak", pass: false, score: 0.25 },
        ],
      }),
      result({ pass: false, score: 0.5, task: "t1", expectKeys: ["intent"], graders: [{ id: "schema", pass: false, score: 0 }] }),
    ]);
    expect(view.tasks.get("t1")).toEqual({ pass: 1, fail: 1, score: 1.5 });
    expect(view.expectKeys.get("intent")).toEqual({ pass: 1, fail: 1, score: 1.5 });
    expect(view.graders.get("schema")).toEqual({ pass: 1, fail: 1, score: 1 });
    expect(view.graders.get("leak")).toEqual({ pass: 0, fail: 1, score: 0.25 });
  });

  it("tracks observed booleans under the all tag and each case tag", () => {
    const view = aggregateOf([
      result({ tags: ["kind:clear"], observed: { needsClarification: true } }),
      result({ tags: ["kind:clear"], observed: { needsClarification: false } }),
      result({ observed: { needsClarification: false } }),
    ]);
    expect(view.observed.get("*|needsClarification")).toEqual({ pass: 1, fail: 2, score: 1 });
    expect(view.observed.get("kind:clear|needsClarification")).toEqual({ pass: 1, fail: 1, score: 1 });
  });

  it("collects distinct primitives and interactions", () => {
    const view = aggregateOf([
      result({ facets: { primitives: ["graph", "plot"], interactions: ["drag"] } }),
      result({ facets: { primitives: ["graph"], interactions: ["drag", "click"] } }),
      result(),
    ]);
    expect([...view.primitives].sort()).toEqual(["graph", "plot"]);
    expect([...view.interactions].sort()).toEqual(["click", "drag"]);
  });

});

describe("createAggregator meta", () => {
  it("accumulates latency, cost sum and cost max from meta", () => {
    const view = aggregateOf([result({ meta: meta(10, 5) }), result({ meta: meta(20, 50) }), result({ meta: meta(30, 7) }), result()]);
    expect(view.latencyMs.count).toBe(3);
    expect(view.costMicroUsd).toEqual({ sum: 62, max: 50 });
  });

  it("matches a batch run whatever the split into aggregators", () => {
    fc.assert(
      fc.property(fc.array(resultArb, { maxLength: 40 }), (results) => {
        const whole = aggregateOf(results);
        const reversed = aggregateOf([...results].reverse());
        expect(reversed.n).toBe(whole.n);
        expect(reversed.passed).toBe(whole.passed);
        expect([...reversed.tags.keys()].sort()).toEqual([...whole.tags.keys()].sort());
      }),
    );
  });
});
