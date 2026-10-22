import type { Frame } from "../../frame/index.js";
import type { Sample } from "../../model/index.js";
import type { Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { curveSamples } from "../curve/sample.js";
import { strokesOf, type Stroke } from "../shared/hit.js";
import { resolvePoint } from "../shared/value.js";
import { ghostOf } from "../prediction-overlay/geometry.js";
import { arrowOf } from "../vector/points.js";

type Model = (props: Props, ctx: RenderCtx) => readonly Sample[];

/** The model points each line-like primitive draws through; a prediction is already in pixels. */
const MODEL_LINES: Readonly<Record<string, Model>> = {
  segment: (p, ctx) => [resolvePoint(p["from"], ctx), resolvePoint(p["to"], ctx)],
  vector: (p, ctx) => {
    const arrow = arrowOf(p, ctx);
    return [arrow.origin, arrow.tip];
  },
  curve: curveSamples,
};

function pixelsOf(props: Props, frame: Frame, ctx: RenderCtx): readonly Sample[] {
  const type = String(props["type"]);
  if (type === "prediction-overlay") return ghostOf(props, frame)?.points ?? [];
  const model = MODEL_LINES[type];
  if (!model) return [];
  return model(props, ctx).map((p) => ({ x: frame.px(p.x), y: frame.py(p.y) }));
}

/**
 * O(primitives · points) The strokes of the scene's lines (segments, vectors, curves, a prediction's ghost) in pixels,
 * which a point's label should not sit on. A line that cannot be resolved here is simply left out.
 */
export function obstaclesOf(self: Props, frame: Frame, ctx: RenderCtx): Stroke[] {
  return ctx.primitives.flatMap((props) => {
    if (props === self || props["id"] === self["id"]) return [];
    try {
      return strokesOf(pixelsOf(props, frame, ctx));
    } catch {
      return [];
    }
  });
}
