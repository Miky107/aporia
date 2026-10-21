import type { SceneSpec } from "@aporia/core";
import { describe, expect, it } from "vitest";
import { renderScene } from "../../render.js";
import { riemannSpec } from "../../test-fixtures.js";

/** The reference figure with its area primitive `r` given the props under test. */
const withArea = (area: Record<string, unknown>): SceneSpec => {
  const spec = riemannSpec();
  return {
    ...spec,
    primitives: spec.primitives.map<SceneSpec["primitives"][number]>((p) =>
      p.id === "r" ? { ...p, ...area } : p,
    ),
  };
};

const valueWith = (area: Record<string, unknown>, params: Record<string, number>): number =>
  Number(renderScene(withArea(area), { params }).derived["r"]?.["value"]);

describe("area interval endpoints bound to a parameter", () => {
  it("integrates exactly from a literal lower bound to a $param upper bound", () => {
    // x^2 over [0, 0.5] integrates to 0.125 / 3.
    expect(valueWith({ method: "exact", interval: [0, "$b"] }, { n: 4, b: 0.5 })).toBeCloseTo(
      0.125 / 3,
      10,
    );
  });

  it("follows the parameter when it changes", () => {
    expect(valueWith({ method: "exact", interval: [0, "$b"] }, { n: 4, b: 1 })).toBeCloseTo(
      1 / 3,
      10,
    );
  });

  it("builds a Riemann approximation over the parameter interval", () => {
    // Left sum of x^2 on [0, 0.5] with n = 4: width 0.125, heights 0, 0.015625, 0.0625, 0.140625.
    expect(valueWith({ method: "left", interval: [0, "$b"] }, { n: 4, b: 0.5 })).toBeCloseTo(
      0.02734375,
      10,
    );
  });
});
