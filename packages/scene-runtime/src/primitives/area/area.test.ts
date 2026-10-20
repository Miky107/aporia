import type { SceneSpec } from "@aporia/core";
import { describe, expect, it } from "vitest";
import { renderScene } from "../../render.js";
import { riemannSpec } from "../../test-fixtures.js";
import { toSvgString } from "../../vdom/index.js";

const withArea = (area: Record<string, unknown>): SceneSpec => {
  const spec = riemannSpec();
  return { ...spec, primitives: spec.primitives.map<SceneSpec["primitives"][number]>((p) => (p.id === "r" ? { ...p, ...area } : p)) };
};
const valueOf = (area: Record<string, unknown>, n = 4): number | undefined =>
  Number(renderScene(withArea(area), { params: { n } }).derived["r"]?.["value"]);

describe("area methods on x^2 over [0,1], n = 4", () => {
  it.each([
    ["left", 0.21875],
    ["right", 0.46875],
    ["mid", 0.328125],
    ["trapezoid", 0.34375],
  ])("%s", (method, expected) => {
    expect(valueOf({ method })).toBeCloseTo(expected, 10);
  });

  it("exact integrates to 1/3 and reports no error", () => {
    const { derived } = renderScene(withArea({ method: "exact" }), { params: { n: 4 } });
    expect(derived["r"]?.["value"]).toBeCloseTo(1 / 3, 6);
    expect(derived["r"]?.["error"]).toBeCloseTo(0, 6);
  });

  it("paints rectangles for riemann, paths for trapezoid and a region for exact", () => {
    const paint = (method: string): string => toSvgString(renderScene(withArea({ method }), { params: { n: 4 } }).tree);
    expect(paint("left").match(/<rect/g)?.length).toBeGreaterThanOrEqual(5);
    expect(paint("trapezoid")).toContain("<path");
    expect(paint("exact")).toContain("<path");
  });

  it("an invalid n degrades the area to its curve fallback", () => {
    const spec = riemannSpec();
    const noReadout = { ...spec, bindings: [{ param: "n", to: ["r.n"] }], primitives: spec.primitives.filter((p) => p.type !== "label-readout") };
    const result = renderScene(noReadout, { params: { n: 100000 } });
    expect(result.degradation.rung).toBe("primitive");
    expect(result.degradation.replaced).toEqual(["r: area -> curve"]);
    // a readout of the missing value cannot be drawn, so the whole figure drops to the table
    expect(renderScene(spec, { params: { n: 100000 } }).degradation.rung).toBe("table");
  });
});
