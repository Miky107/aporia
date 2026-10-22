import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { renderScene } from "../../render.js";
import { displayProblems } from "../../scene/display.js";
import { sineSpec, withPrimitives } from "../../test-fixtures.js";
import { toSvgString } from "../../vdom/index.js";

const SINE_DRAW = fileURLToPath(
  new URL(
    "../../../../../contracts/scenes-fixtures/compose.scene/gen-draw-sine-shape-029.json",
    import.meta.url,
  ),
);

/** A stroke over the sine, lifted by `lift` (model units). */
const strokeOver = (lift: number): number[][] =>
  [0, 1, 2, 3, 4, 5, 6].map((x) => [x, Math.sin(x) + lift]);

const shapeOverlay = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: "prediction-overlay",
  id: "po",
  on: "ax",
  kind: "shape",
  compareTo: "f",
  ...extra,
});

const paint = (overlay: Record<string, unknown>) => {
  const result = renderScene(withPrimitives(sineSpec(), overlay), { params: { x0: 1 } });
  return { result, svg: toSvgString(result.tree) };
};

describe("prediction-overlay against a curve", () => {
  it("draws the sine scene whose drawing is still to come, instead of falling to the table", () => {
    const { spec } = JSON.parse(readFileSync(SINE_DRAW, "utf8")) as { spec: unknown };
    const result = renderScene(spec);
    expect(result.degradation.rung).toBe("none");
    expect(result.degradation.replaced).toEqual([]);
    expect(toSvgString(result.tree)).toContain('data-primitive="prediction-overlay"');
    expect(displayProblems(spec)).toEqual([]);
  });

  it("matches a stroke that follows the curve and says so", () => {
    const { result, svg } = paint(shapeOverlay({ polyline: strokeOver(0.05) }));
    expect(result.degradation.rung).toBe("none");
    expect(result.derived["po"]?.["differs"]).toBe(0);
    expect(result.derived["po"]?.["delta"]).toBeCloseTo(0.05, 6);
    expect(svg).toContain("your drawing follows the curve");
  });

  it("flags a stroke that strays from the curve and says so", () => {
    const { result, svg } = paint(shapeOverlay({ polyline: strokeOver(0.8) }));
    expect(result.derived["po"]?.["differs"]).toBe(1);
    expect(svg).toContain("your drawing strays from the curve");
    expect(svg).toContain('stroke-dasharray="5 4"');
  });

  it("degrades to a highlight of what it compares to, not to the table, when it has nothing to compare", () => {
    const point = { type: "point", id: "pt", at: { x: 1, y: 0.5 }, on: "ax" };
    const spec = withPrimitives(
      sineSpec(),
      point,
      shapeOverlay({ kind: "value", value: 0.5, compareTo: "pt" }),
    );
    const result = renderScene(spec, { params: { x0: 1 } });
    expect(result.degradation.replaced).toEqual(["po: prediction-overlay -> highlight"]);
    expect(result.degradation.rung).toBe("primitive");
    expect(toSvgString(result.tree)).toContain('data-primitive="highlight"');
  });
});
