import type { Sample } from "../../model/index.js";
import { requireFrame, type Frame } from "../../frame/index.js";
import { asBoolean, asString, RenderError, type Props } from "../../props/read.js";
import { h, type AttrInput, type VNode } from "../../vdom/index.js";
import { closedPath } from "../shared/path.js";
import { toneColor, type Tone } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { centerOf, kindOf, MIN_POINTS, radiusOf, verticesOf } from "./geometry.js";

const TONES: readonly Tone[] = ["accent", "tension", "muted"];
const STROKE_WIDTH = 1.5;
const FILL_OPACITY = 0.25;

/** Model point to pixels; throws when the scale cannot place it (for example a log scale at zero). */
function toPixel(point: Sample, frame: Frame): Sample {
  const x = frame.px(point.x);
  const y = frame.py(point.y);
  if (!Number.isFinite(x) || !Number.isFinite(y))
    throw new RenderError("shape lies outside the scale domain");
  return { x, y };
}

/** Stroke, optional fill and the clip and motion of the primitive. */
function paintOf(props: Props, ctx: RenderCtx): AttrInput {
  const color = toneColor(props["tone"], TONES, "accent");
  const filled = asBoolean(props["fill"], false);
  return {
    fill: filled ? color : "none",
    "fill-opacity": filled ? FILL_OPACITY : 1,
    stroke: color,
    "stroke-width": STROKE_WIDTH,
    ...ctx.clip,
    ...ctx.motion,
  };
}

/**
 * The circle as an ellipse. The radius is measured along each axis, so with an `aspect` other than equal
 * the model circle becomes an ellipse on the page; this is the faithful drawing of a model-space circle.
 */
function circleNode(props: Props, ctx: RenderCtx, frame: Frame): VNode {
  const model = centerOf(props, ctx);
  const radius = radiusOf(props, ctx);
  const at = toPixel(model, frame);
  const rx = Math.abs(frame.px(model.x + radius) - at.x);
  const ry = Math.abs(frame.py(model.y + radius) - at.y);
  if (!Number.isFinite(rx) || !Number.isFinite(ry))
    throw new RenderError("shape radius lies outside the scale domain");
  return h("ellipse", { cx: at.x, cy: at.y, rx, ry, ...paintOf(props, ctx) });
}

/** The polygon as a closed path through its vertices in pixels. */
function polygonNode(props: Props, ctx: RenderCtx, frame: Frame): VNode {
  const vertices = verticesOf(props, ctx);
  if (vertices.length < MIN_POINTS)
    throw new RenderError(`shape polygon needs at least ${String(MIN_POINTS)} points`);
  return h("path", {
    d: closedPath(vertices.map((v) => toPixel(v, frame))),
    ...paintOf(props, ctx),
  });
}

/** O(n) One circle or polygon on the axes frame, in model coordinates mapped through the frame's scales. */
export function renderShape(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "shape");
  const id = asString(props["id"], "shape");
  const body =
    kindOf(props) === "polygon" ? polygonNode(props, ctx, frame) : circleNode(props, ctx, frame);
  return [h("g", { "data-key": id, "data-primitive": "shape", "data-id": id }, [body])];
}
