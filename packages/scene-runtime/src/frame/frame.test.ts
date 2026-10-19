import { describe, expect, it } from "vitest";
import { buildFrame, ticksFor, makeScale, niceStep } from "./index.js";

const axes = (extra: Record<string, unknown> = {}) => ({ x: { range: [0, 10] }, y: { range: [0, 5] }, ...extra });

describe("scales", () => {
  it("maps linear and log domains onto pixels", () => {
    expect(makeScale("linear", [0, 10], [0, 100])(5)).toBe(50);
    expect(makeScale("log", [1, 100], [0, 200])(10)).toBeCloseTo(100, 9);
  });
});

describe("ticks", () => {
  it("picks 1-2-5 steps", () => {
    expect(niceStep(10, 5)).toBe(2);
    expect(ticksFor("linear", [0, 1])).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
  });
  it("uses decades on log axes", () => {
    expect(ticksFor("log", [1, 1000])).toEqual([1, 10, 100, 1000]);
  });
});

describe("buildFrame", () => {
  it("builds scales that hit the plot corners", () => {
    const f = buildFrame(axes(), 600, 400);
    expect(f.px(0)).toBe(f.plot.left);
    expect(f.px(10)).toBe(f.plot.right);
    expect(f.py(0)).toBe(f.plot.bottom);
    expect(f.py(5)).toBe(f.plot.top);
  });
  it("aspect equal gives the same pixels per unit on both axes", () => {
    const f = buildFrame(axes({ aspect: "equal" }), 600, 400);
    expect((f.px(1) - f.px(0)) / (f.py(0) - f.py(1))).toBeCloseTo(1, 9);
  });
  it("widens a degenerate range and rejects a reversed one", () => {
    expect(buildFrame({ x: { range: [2, 2] }, y: { range: [0, 1] } }, 600, 400).x.range).toEqual([1, 3]);
    expect(() => buildFrame({ x: { range: [3, 1] }, y: { range: [0, 1] } }, 600, 400)).toThrow(/reversed/);
  });
  it("rejects tiny viewports and missing axes", () => {
    expect(() => buildFrame(axes(), 50, 50)).toThrow(/too small/);
    expect(() => buildFrame({ x: { range: [0, 1] } }, 600, 400)).toThrow(/axes.y/);
  });
});
