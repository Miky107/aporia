import type { Sample } from "../../model/index.js";
import { requireFrame, type Frame } from "../../frame/index.js";
import { asBoolean, asString, RenderError, type Props } from "../../props/read.js";
import { h, type AttrInput, type VNode } from "../../vdom/index.js";
import { haloText } from "../shared/boxes.js";
import { closedPath } from "../shared/path.js";
import { color as paint, toneColor, type Tone } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { centerOf, kindOf, MIN_POINTS, radiusOf, verticesOf } from "./geometry.js";

const TONES: readonly Tone[] = ["accent", "tension", "muted"];
const STROKE_WIDTH = 1.5;
/** A region wash, not a block of colour: the curve and labels on top stay the figure. */
const FILL_OPACITY = 0.12;
/** A filled shape covering more of the plot than this is drawn as an outline: a fill must mark a region, not the canvas. */
const MAX_FILL_COVER = 0.6;
const LABEL_PAD = 10;

type Box = Frame["plot"];

/** O(n) Bounding box of pixel points. */
function boundsOf(points: readonly Sample[]): Box {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
}

/** O(1) Share of the plot area a box covers, clipped to the plot. */
function coverOf(box: Box, plot: Box): number {
  const w = Math.max(0, Math.min(box.right, plot.right) - Math.max(box.left, plot.left));
  const h = Math.max(0, Math.min(box.bottom, plot.bottom) - Math.max(box.top, plot.top));
  const area = (plot.right - plot.left) * (plot.bottom - plot.top);
  return area > 0 ? (w * h) / area : 1;
}

/** O(1) The region's label at its centre, kept inside the plot with a margin. */
function labelNode(props: Props, box: Box, plot: Box): VNode[] {
  const text = asString(props["label"], "");
  if (text === "") return [];
  const clamp = (v: number, lo: number, hi: number): number =>
    Math.min(Math.max(v, lo), Math.max(lo, hi));
  const x = clamp(
    (box.left + box.right) / 2,
    plot.left + LABEL_PAD * 3,
    plot.right - LABEL_PAD * 3,
  );
  const y = clamp(
    (box.top + box.bottom) / 2 + 4,
    plot.top + LABEL_PAD,
    plot.bottom - LABEL_PAD / 2,
  );
  return [haloText(x, y, text, paint("ink"))];
}

/** Model point to pixels; throws when the scale cannot place it (for example a log scale at zero). */
function toPixel(point: Sample, frame: Frame): Sample {
  const x = frame.px(point.x);
  const y = frame.py(point.y);
  if (!Number.isFinite(x) || !Number.isFinite(y))
    throw new RenderError("shape lies outside the scale domain");
  return { x, y };
}

/** Stroke, optional fill and the clip and motion of the primitive; `wide` shapes lose their fill. */
function paintOf(props: Props, ctx: RenderCtx, wide: boolean): AttrInput {
  const color = toneColor(props["tone"], TONES, "accent");
  const filled = asBoolean(props["fill"], false) && !wide;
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
function circleNode(props: Props, ctx: RenderCtx, frame: Frame): VNode[] {
  const model = centerOf(props, ctx);
  const radius = radiusOf(props, ctx);
  const at = toPixel(model, frame);
  const rx = Math.abs(frame.px(model.x + radius) - at.x);
  const ry = Math.abs(frame.py(model.y + radius) - at.y);
  if (!Number.isFinite(rx) || !Number.isFinite(ry))
    throw new RenderError("shape radius lies outside the scale domain");
  const box = { left: at.x - rx, top: at.y - ry, right: at.x + rx, bottom: at.y + ry };
  const wide = coverOf(box, frame.plot) > MAX_FILL_COVER;
  return [
    h("ellipse", { cx: at.x, cy: at.y, rx, ry, ...paintOf(props, ctx, wide) }),
    ...labelNode(props, box, frame.plot),
  ];
}

/** The polygon as a closed path through its vertices in pixels. */
function polygonNode(props: Props, ctx: RenderCtx, frame: Frame): VNode[] {
  const vertices = verticesOf(props, ctx);
  if (vertices.length < MIN_POINTS)
    throw new RenderError(`shape polygon needs at least ${String(MIN_POINTS)} points`);
  const pixels = vertices.map((v) => toPixel(v, frame));
  const box = boundsOf(pixels);
  const wide = coverOf(box, frame.plot) > MAX_FILL_COVER;
  return [
    h("path", { d: closedPath(pixels), ...paintOf(props, ctx, wide) }),
    ...labelNode(props, box, frame.plot),
  ];
}

/** O(n) One circle or polygon on the axes frame, in model coordinates mapped through the frame's scales. */
export function renderShape(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "shape");
  const id = asString(props["id"], "shape");
  const body =
    kindOf(props) === "polygon" ? polygonNode(props, ctx, frame) : circleNode(props, ctx, frame);
  return [h("g", { "data-key": id, "data-primitive": "shape", "data-id": id }, body)];
}
