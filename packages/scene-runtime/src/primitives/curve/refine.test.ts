import { describe, expect, it } from "vitest";
import { sampleFunction } from "../../model/index.js";
import { refineSamples } from "./refine.js";

/** A resonance notch in dB: -36 dB at its centre, far narrower than a 200-sample step over [1540, 1560]. */
const notch = (x: number): number => {
  const d = (x - 1550.0031) / 0.007;
  return 10 * Math.log10((d * d + 0.00025) / (d * d + 1));
};

describe("refineSamples", () => {
  it("finds a notch narrower than the grid step", () => {
    const base = sampleFunction(notch, [1540, 1560], 200);
    const coarse = Math.min(...base.map((s) => s.y));
    const refined = refineSamples(notch, base);
    const deep = Math.min(...refined.map((s) => s.y));
    expect(coarse).toBeGreaterThan(-30);
    expect(deep).toBeLessThan(-35.5);
    expect(refined.every((s, i) => i === 0 || s.x >= (refined[i - 1]?.x ?? -Infinity))).toBe(true);
  });

  it("leaves a straight line as it is and bisects a step", () => {
    const line = sampleFunction((x) => 2 * x, [0, 1], 20);
    expect(refineSamples((x) => 2 * x, line)).toEqual(line);
    const step = (x: number): number => (x < 0.503 ? 0 : 1);
    const refined = refineSamples(step, sampleFunction(step, [0, 1], 11));
    expect(refined.length).toBeGreaterThan(11);
  });
});
