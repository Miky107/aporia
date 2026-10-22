import { message } from "../../a11y/template.js";
import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { toneColor } from "../shared/tones.js";
import type { Derived, PrimitiveDef, RenderCtx } from "../types.js";
import { bboxOf, pixelOf, strokesOf } from "./strokes.js";

/** O(points) One round-joined polyline per stroke; points the frame cannot place (a log axis at 0) are skipped. */
function renderSketch(props: Props, ctx: RenderCtx): VNode[] {
  const stroke = toneColor(props["tone"], ["ink", "accent", "tension", "muted"], "tension");
  const lines = strokesOf(props["strokes"]).map((points, i) => {
    const placed = points.map((p) => pixelOf(p, ctx)).filter((p) => p.every(Number.isFinite));
    const path = placed.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    return h("polyline", {
      "data-stroke": i,
      points: path,
      fill: "none",
      stroke,
      "stroke-width": 2.5,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "stroke-opacity": 0.9,
    });
  });
  return [
    h(
      "g",
      { "data-primitive": "sketch-layer", "data-id": asString(props["id"], ""), ...ctx.clip },
      lines,
    ),
  ];
}

const deriveSketch = (props: Props): Derived => ({ bbox: bboxOf(strokesOf(props["strokes"])) });

const describeSketch = (props: Props, derived: Derived, ctx: RenderCtx): string =>
  message(
    "describe.sketch-layer",
    { ...props, strokes: strokesOf(props["strokes"]), derived },
    ctx.locale,
  );

/** What the reader drew over the figure: input, not output, so it paints above every other mark. */
export const sketchLayer: PrimitiveDef = {
  phase: 3,
  render: renderSketch,
  derive: deriveSketch,
  describe: describeSketch,
};
