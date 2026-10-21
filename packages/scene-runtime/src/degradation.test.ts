import { describe, expect, it } from "vitest";
import { renderScene } from "./render.js";
import { riemannSpec, sineSpec } from "./test-fixtures.js";
import { toSvgString } from "./vdom/index.js";
import type { PrimitiveDef } from "./primitives/index.js";
import { loadedRenderers } from "./renderers.js";

const failing = (): never => {
  throw new Error("boom");
};
const broken = (of: PrimitiveDef): PrimitiveDef => ({ ...of, render: failing });
const loaded = (type: string): PrimitiveDef => {
  const def = loadedRenderers()[type];
  if (!def) throw new Error(`renderer ${type} is not loaded`);
  return def;
};

describe("ADR-028 degradation ladder", () => {
  it("renders as authored when nothing fails", () => {
    expect(renderScene(riemannSpec(), { params: { n: 4 } }).degradation).toEqual({
      rung: "none",
      reasons: [],
      replaced: [],
    });
  });

  it("an invalid spec with a usable model degrades to a table", () => {
    const invalid = { ...riemannSpec(), version: "9" };
    const result = renderScene(invalid, { params: { n: 4 } });
    expect(result.degradation.rung).toBe("table");
    expect(result.degradation.reasons.join(" ")).toContain("version");
    expect(toSvgString(result.tree)).toContain('data-primitive="table"');
    expect(result.a11yText).toContain("Table of the model");
  });

  it("a spec that fails its model checks degrades to a table", () => {
    const spec = riemannSpec();
    const bad = {
      ...spec,
      model: { ...spec.model, checks: [{ at: { x: 1 }, expect: { y: 5 }, tol: 1e-9 }] },
    };
    const result = renderScene(bad, { params: { n: 4 } });
    expect(result.degradation.rung).toBe("table");
    expect(result.degradation.reasons[0]).toContain("model.checks[0]");
  });

  it("garbage input degrades to text", () => {
    const result = renderScene("nope");
    expect(result.degradation.rung).toBe("text");
    expect(result.a11yText).toContain("The figure could not be drawn");
    expect(toSvgString(result.tree)).toContain("<text");
  });

  it("an injected failing area falls back to its degradesTo primitive (curve)", () => {
    const area = broken(loaded("area"));
    const result = renderScene(riemannSpec(), { params: { n: 4 }, renderers: { area } });
    expect(result.degradation.rung).toBe("primitive");
    expect(result.degradation.replaced).toEqual(["r: area -> curve"]);
    expect(result.degradation.reasons).toEqual([expect.stringMatching(/^r: area -> curve: \S/)]);
    expect(toSvgString(result.tree)).toContain('data-primitive="curve"');
  });

  it("an injected failing curve (degradesTo null) degrades to a table of the model", () => {
    const curve = broken(loaded("curve"));
    const result = renderScene(sineSpec(), { params: { x0: 1 }, renderers: { curve } });
    expect(result.degradation.rung).toBe("table");
    expect(result.degradation.reasons).toEqual(["boom"]);
    expect(result.derived["table"]).toBeDefined();
  });

  it("falls to text when the table cannot be built either", () => {
    const curve = broken(loaded("curve"));
    const table = broken(loaded("table"));
    const result = renderScene(sineSpec(), { renderers: { curve, table } });
    expect(result.degradation.rung).toBe("text");
    expect(result.degradation.reasons).toEqual(["boom", "boom"]);
  });
});
