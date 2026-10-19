import { describe, expect, it } from "vitest";
import { renderScene } from "../render.js";
import { riemannSpec, sineSpec, withPrimitives } from "../test-fixtures.js";
import { toSvgString } from "../vdom/index.js";

const sentences = (spec: unknown, params: Record<string, number> = { n: 4, x0: 1 }): string =>
  renderScene(spec, { params }).a11yText;

describe("Spanish descriptions per primitive", () => {
  it("axes", () => {
    expect(sentences(riemannSpec())).toContain("Ejes x de 0 a 1 y y de 0 a 1,2");
  });
  it("curve", () => {
    expect(sentences(sineSpec())).toMatch(/Curva sin\(x\), con subidas y bajadas de 0 a 6,28/);
  });
  it("area", () => {
    expect(sentences(riemannSpec())).toContain("Área bajo f entre 0 y 1 con 4 rectángulos, valor 0,219");
  });
  it("label-readout", () => {
    expect(sentences(riemannSpec())).toContain("suma: 0,219");
  });

  it("point", () => {
    const spec = withPrimitives(sineSpec(), { type: "point", id: "p", at: { x: 1, y: "sin(1)" }, on: "ax", label: "P" });
    expect(sentences(spec)).toContain("Punto P");
  });

  it("segment", () => {
    const spec = withPrimitives(sineSpec(), { type: "segment", id: "s", from: { x: 0, y: 0 }, to: { x: 3, y: 4 }, on: "ax" });
    const result = renderScene(spec, { params: { x0: 1 } });
    expect(result.degradation.rung).toBe("none");
    expect(result.derived["s"]).toMatchObject({ length: 5 });
    expect(result.a11yText).toMatch(/Segmento/);
  });

  it("prediction-overlay says coincide or difiere", () => {
    const base = withPrimitives(riemannSpec(), { type: "prediction-overlay", id: "pred", value: 0.5, compareTo: "r.value", on: "ax" });
    const far = renderScene(base, { params: { n: 4 } });
    expect(far.derived["pred"]).toMatchObject({ differs: 1 });
    expect(toSvgString(far.tree)).toContain("difiere");
    const close = renderScene(withPrimitives(riemannSpec(), { type: "prediction-overlay", id: "pred", value: 0.21875, compareTo: "r.value", on: "ax" }), { params: { n: 4 } });
    expect(close.derived["pred"]).toMatchObject({ differs: 0 });
    expect(toSvgString(close.tree)).toContain("coincide");
  });

  it("prediction-overlay draws a dashed polyline for a shape", () => {
    const spec = withPrimitives(riemannSpec(), { type: "prediction-overlay", id: "pred", polyline: [[0, 0], [0.5, 0.25], [1, 1]], on: "ax" });
    expect(toSvgString(renderScene(spec, { params: { n: 4 } }).tree)).toContain("stroke-dasharray");
  });

  it("table lists rows and columns", () => {
    const spec = withPrimitives(sineSpec(), {
      type: "table",
      id: "t",
      columns: [{ key: "x", label: "x" }, { key: "y", label: "y", unit: "m" }],
      rows: [{ x: 2, y: 1 }, { x: 1, y: 3 }],
      sortBy: "x",
      highlightRow: 0,
    });
    const result = renderScene(spec, { params: { x0: 1 } });
    expect(result.degradation.rung).toBe("none");
    expect(result.a11yText).toMatch(/Tabla/);
    expect(toSvgString(result.tree)).toContain("y (m)");
  });
});
