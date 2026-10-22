import { describe, expect, it } from "vitest";
import { renderScene } from "../../render.js";
import { sineSpec, withPrimitives } from "../../test-fixtures.js";
import { toSvgString } from "../../vdom/index.js";
import { draw } from "../text-structure.harness.js";
import { sketchLayer } from "./index.js";
import { bboxOf, strokesOf } from "./strokes.js";

const strokes = [
  [
    [0, 0],
    [1, 0.5],
    [2, 1],
  ],
  [[3, -1]],
  "not a stroke",
  [
    [Number.NaN, 1],
    [4, "y"],
  ],
];

describe("sketch-layer", () => {
  it("keeps only polylines of finite pairs and boxes them", () => {
    const kept = strokesOf(strokes);
    expect(kept).toHaveLength(2);
    expect(bboxOf(kept)).toEqual([0, -1, 3, 1]);
    expect(bboxOf([])).toEqual([]);
  });

  it("draws model coordinates through the axes, above the curve, and describes the strokes", () => {
    const spec = withPrimitives(sineSpec(), {
      type: "sketch-layer",
      id: "sk",
      on: "ax",
      strokes: strokesOf(strokes),
    });
    const result = renderScene(spec, { params: { x0: 1 } });
    expect(result.degradation.rung).toBe("none");
    expect(result.derived["sk"]).toEqual({ bbox: [0, -1, 3, 1] });
    expect(result.a11yText).toContain("2 strokes by the reader");
    const svg = toSvgString(result.tree);
    expect(svg.indexOf('data-primitive="sketch-layer"')).toBeGreaterThan(
      svg.indexOf('data-primitive="curve"'),
    );
    expect(svg).toContain('stroke="var(--scene-tension');
  });

  it("reads fractions of the region without a frame, in the tone asked for", () => {
    const props = {
      type: "sketch-layer",
      id: "sk",
      tone: "accent",
      strokes: [
        [
          [0.25, 0.5],
          [0.75, 0.5],
        ],
      ],
    };
    const { svg } = draw(sketchLayer, [props], 0, { width: 400, height: 200 });
    expect(svg).toContain('points="100.0,100.0 300.0,100.0"');
    expect(svg).toContain("--scene-accent");
  });
});
