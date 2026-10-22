import { describe, expect, it } from "vitest";
import { renderScene } from "../render.js";
import { riemannSpec, sineSpec, withPrimitives } from "../test-fixtures.js";
import { toSvgString } from "../vdom/index.js";

const sentences = (spec: unknown, params: Record<string, number> = { n: 4, x0: 1 }): string =>
  renderScene(spec, { params }).a11yText;

describe("descriptions per primitive", () => {
  it("axes", () => {
    expect(sentences(riemannSpec())).toContain("Axes x from 0 to 1 and y from 0 to 1.2");
  });
  it("curve", () => {
    expect(sentences(sineSpec())).toMatch(/Curve sin\(x\), with ups and downs from 0 to 6\.28/);
  });
  it("area", () => {
    expect(sentences(riemannSpec())).toContain(
      "Area under f between 0 and 1 with 4 rectangles, value 0.219",
    );
  });
  it("label-readout", () => {
    expect(sentences(riemannSpec())).toContain("sum: 0.22");
  });
  it("label-readout prints no unit for a pure number", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "label-readout",
      id: "pure",
      label: "share",
      value: "$n / 8",
      unit: "1",
      corner: "top-left",
    });
    const svg = toSvgString(renderScene(spec, { params: { n: 4 } }).tree);
    expect(svg).toContain("share = 0.50<");
  });
  it("point", () => {
    const spec = withPrimitives(sineSpec(), {
      type: "point",
      id: "p",
      at: { x: 1, y: "sin(1)" },
      on: "ax",
      label: "P",
    });
    expect(sentences(spec)).toContain("Point P at (1, 0.841)");
  });

  it("segment", () => {
    const spec = withPrimitives(sineSpec(), {
      type: "segment",
      id: "s",
      from: { x: 0, y: 0 },
      to: { x: 3, y: 4 },
      on: "ax",
    });
    const result = renderScene(spec, { params: { x0: 1 } });
    expect(result.degradation.rung).toBe("none");
    expect(result.derived["s"]).toMatchObject({ length: 5 });
    expect(result.a11yText).toMatch(/Segment from \(0, 0\) to \(3, 4\)/);
  });
});

describe("descriptions per primitive — readout chips", () => {
  it("label-readout lists a chip, approximate when its digits round the value", () => {
    const readout = {
      type: "label-readout",
      label: "share",
      unit: "°",
      corner: "top-left",
      chip: true,
    };
    const spec = withPrimitives(
      riemannSpec(),
      { ...readout, id: "third", value: "$n / 3" },
      { ...readout, id: "half", value: "$n / 8", corner: "top-right" },
    );
    const result = renderScene(spec, { params: { n: 4 } });
    expect(result.derived["third"]?.["chip"]).toBe("share ≈ 1.33 °");
    expect(result.derived["half"]?.["chip"]).toBe("share = 0.50 °");
    expect(toSvgString(result.tree)).toContain('data-chip="share ≈ 1.33 °"');
    expect(result.derived["sum"]?.["chip"]).toBeUndefined();
  });
});

describe("descriptions per primitive — overlays and tables", () => {
  it("prediction-overlay says matches or differs", () => {
    const base = withPrimitives(riemannSpec(), {
      type: "prediction-overlay",
      id: "pred",
      value: 0.5,
      compareTo: "r.value",
      on: "ax",
    });
    const far = renderScene(base, { params: { n: 4 } });
    expect(far.derived["pred"]).toMatchObject({ differs: 1 });
    expect(toSvgString(far.tree)).toContain("differs");
    const close = renderScene(
      withPrimitives(riemannSpec(), {
        type: "prediction-overlay",
        id: "pred",
        value: 0.21875,
        compareTo: "r.value",
        on: "ax",
      }),
      { params: { n: 4 } },
    );
    expect(close.derived["pred"]).toMatchObject({ differs: 0 });
    expect(toSvgString(close.tree)).toContain("matches");
  });

  it("prediction-overlay draws a dashed polyline for a shape", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "prediction-overlay",
      id: "pred",
      polyline: [
        [0, 0],
        [0.5, 0.25],
        [1, 1],
      ],
      on: "ax",
    });
    expect(toSvgString(renderScene(spec, { params: { n: 4 } }).tree)).toContain("stroke-dasharray");
  });

  it("table lists rows and columns", () => {
    const spec = withPrimitives(sineSpec(), {
      type: "table",
      id: "t",
      columns: [
        { key: "x", label: "x" },
        { key: "y", label: "y", unit: "m" },
      ],
      rows: [
        { x: 2, y: 1 },
        { x: 1, y: 3 },
      ],
      sortBy: "x",
      highlightRow: 0,
    });
    const result = renderScene(spec, { params: { x0: 1 } });
    expect(result.degradation.rung).toBe("none");
    expect(result.a11yText).toMatch(/Table of 2 rows and 2 columns/);
    expect(toSvgString(result.tree)).toContain("y (m)");
  });
});

describe("language of the runtime's own text", () => {
  it("defaults to English numbers and words", () => {
    const text = sentences(riemannSpec());
    expect(text).toContain("0.219");
    expect(text).toContain("rising");
  });

  it("formats numbers by locale and reads runtime words from the host's translations", () => {
    const base = withPrimitives(riemannSpec(), {
      type: "prediction-overlay",
      id: "pred",
      value: 0.5,
      compareTo: "r.value",
      on: "ax",
    });
    const messages = {
      "trend.rising": "creciente",
      "prediction.differs": "tu predicción {value} difiere (Δ {delta})",
    };
    const spanish = renderScene(base, { params: { n: 4 }, locale: "es", messages });
    expect(spanish.a11yText).toContain("0,219");
    expect(spanish.a11yText).toContain("creciente");
    expect(toSvgString(spanish.tree)).toContain("tu predicción 0,5 difiere");
    expect(toSvgString(spanish.tree)).toContain('lang="es"');
    const untranslated = renderScene(base, { params: { n: 4 }, locale: "es" });
    expect(untranslated.a11yText).toContain("rising");
  });
});
