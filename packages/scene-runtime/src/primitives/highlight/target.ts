import { requireFrame, type Frame } from "../../frame/index.js";
import type { Sample } from "../../model/index.js";
import { asString, RenderError, type Props } from "../../props/read.js";
import { spanRects } from "../annotated-text/geometry.js";
import { spansOf, targetOf } from "../annotated-text/spans.js";
import type { Box } from "../shared/boxes.js";
import { chartNodeBox, hasChartNodes } from "./chart-nodes.js";
import { resolvePoint } from "../shared/value.js";
import { frameText } from "../text-frame/frame.js";
import { LINE_H, PAD, type TextLayout } from "../text-frame/layout.js";
import type { RenderCtx } from "../types.js";
import { arrowOf } from "../vector/points.js";

/** Padding around the geometry of a whole primitive; a lone point therefore gets a 12px box. */
const MARGIN = 6;

/** `primitiveId` or `primitiveId.nodeId`; ids have no dot, so the first dot splits them. */
export function splitTarget(target: string): [string, string | undefined] {
  const dot = target.indexOf(".");
  return dot < 0 ? [target, undefined] : [target.slice(0, dot), target.slice(dot + 1)];
}

function primitiveNamed(id: string, ctx: RenderCtx): Props {
  const found = ctx.primitives.find((p) => p["id"] === id);
  if (!found) throw new RenderError(`highlight.target must name a primitive (got "${id}")`);
  return found;
}

/** Model points that bound a point, segment or vector. */
function endpointsOf(p: Props, ctx: RenderCtx): Sample[] {
  if (p["type"] === "point") return [resolvePoint(p["at"], ctx)];
  if (p["type"] === "segment") return [resolvePoint(p["from"], ctx), resolvePoint(p["to"], ctx)];
  const arrow = arrowOf(p, ctx);
  return [arrow.origin, arrow.tip];
}

/** Padded pixel box around model points. */
function boundsOf(points: readonly Sample[], frame: Frame): Box {
  const xs = points.map((p) => frame.px(p.x));
  const ys = points.map((p) => frame.py(p.y));
  if (![...xs, ...ys].every(Number.isFinite))
    throw new RenderError("highlight target lies outside the scale");
  const x1 = Math.min(...xs) - MARGIN;
  const y1 = Math.min(...ys) - MARGIN;
  const x2 = Math.max(...xs) + MARGIN;
  const y2 = Math.max(...ys) + MARGIN;
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** The text area of a text-frame or annotated-text: full width, as many lines as the text has. */
function layoutOf(p: Props, ctx: RenderCtx): TextLayout {
  if (p["type"] === "annotated-text") return targetOf(p, ctx).layout;
  return frameText(p, ctx).layout;
}

function textBox(p: Props, ctx: RenderCtx): Box {
  const lines = Math.max(layoutOf(p, ctx).lines, 1);
  return { x: 0, y: 0, w: ctx.width, h: Math.min(ctx.height, 2 * PAD + lines * LINE_H) };
}

const GEOMETRY = ["point", "segment", "vector"];
const TEXT = ["text-frame", "annotated-text"];

/** The box of a whole primitive: its geometry, its text area, or else the plot (the whole canvas without a frame). */
function wholeBox(p: Props, ctx: RenderCtx): Box {
  const type = asString(p["type"], "");
  if (GEOMETRY.includes(type))
    return boundsOf(endpointsOf(p, ctx), requireFrame(ctx.frame, "highlight"));
  if (TEXT.includes(type)) return textBox(p, ctx);
  const plot = ctx.frame?.plot;
  if (!plot) return { x: 0, y: 0, w: ctx.width, h: ctx.height };
  return { x: plot.left, y: plot.top, w: plot.right - plot.left, h: plot.bottom - plot.top };
}

/** One rectangle per visible line of a span of an annotated-text, or the box of a bar, dot or grid cell; unknown parts are errors. */
function nodeBoxes(p: Props, node: string, ctx: RenderCtx): Box[] {
  const label = `${asString(p["id"], "")}.${node}`;
  if (hasChartNodes(p["type"])) return [chartNodeBox(p, node, ctx)];
  if (p["type"] !== "annotated-text")
    throw new RenderError(`highlight.target ${label} has no node geometry`);
  const target = targetOf(p, ctx);
  const span = spansOf(p, target.text).find((s) => s.id === node);
  if (!span || span.hidden)
    throw new RenderError(`highlight.target names no visible span "${node}"`);
  const rects = spanRects(span, target, ctx.width - target.gutter, ctx.height);
  if (rects.length === 0)
    throw new RenderError(`highlight.target ${label} lies outside the canvas`);
  return rects;
}

/** The boxes a target covers: one for a whole primitive, one per visible line for a span. Throws RenderError when unresolvable. */
export function boxesOf(target: string, ctx: RenderCtx): Box[] {
  const [id, node] = splitTarget(target);
  const primitive = primitiveNamed(id, ctx);
  return node === undefined ? [wholeBox(primitive, ctx)] : nodeBoxes(primitive, node, ctx);
}
