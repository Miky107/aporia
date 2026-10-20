import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { gradeProbeTruth } from "./probe-truth";
import { computeTruth, directionOf } from "./truth";

const direction = { probe: { expr: "n * 2", from: { n: 1 }, to: { n: 3 }, kind: "direction" } };
const value = { probe: { expr: "n * 2", from: { n: 1 }, to: { n: 3 }, kind: "value" } };

describe("gradeProbeTruth", () => {
  it("passes when the output direction matches the computed one", () => {
    expect(gradeProbeTruth(undefined, { truth: "up" }, { oracle: direction }).pass).toBe(true);
  });

  it("fails with probe.mismatch on the wrong direction", () => {
    const result = gradeProbeTruth(undefined, { truth: "down" }, { oracle: direction });
    expect(result.ruleIds).toEqual(["probe.mismatch"]);
  });

  it("compares values within tolerance, at a custom path", () => {
    const oracle = { ...value, probe: { ...value.probe, path: "a.b" }, tolerance: 0.01 };
    expect(gradeProbeTruth(undefined, { a: { b: 6.005 } }, { oracle }).pass).toBe(true);
    expect(gradeProbeTruth(undefined, { a: { b: 6.5 } }, { oracle }).pass).toBe(false);
    expect(gradeProbeTruth(undefined, {}, { oracle }).details).toContain("missing");
  });

  it("reports an oracle error and an evaluation error", () => {
    expect(gradeProbeTruth(undefined, {}, { oracle: {} }).ruleIds).toEqual(["probe.oracle"]);
    const broken = { probe: { ...direction.probe, expr: "(((" } };
    expect(gradeProbeTruth(undefined, { truth: "up" }, { oracle: broken }).ruleIds).toEqual(["probe.eval"]);
  });

  it("directionOf is antisymmetric", () => {
    const flip = { up: "down", down: "up", same: "same" } as const;
    fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }), fc.double({ noNaN: true, noDefaultInfinity: true }), (a, b) => {
        expect(directionOf(b, a)).toBe(flip[directionOf(a, b)]);
      }),
    );
  });

  it("computeTruth of a linear expression matches arithmetic", () => {
    fc.assert(
      fc.property(fc.integer({ min: -100, max: 100 }), (n) => {
        const result = computeTruth({ expr: "n + 1", from: { n: 0 }, to: { n }, kind: "value" });
        expect(result).toEqual({ ok: true, truth: n + 1 });
      }),
    );
  });
});
