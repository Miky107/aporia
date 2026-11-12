import type { Frame } from "../../frame/index.js";
import { isFrameType } from "../../frame/index.js";
import type { Props } from "../../props/read.js";
import type { Pt } from "../assembly/geometry.js";
import { geometryOf, orientOf, rectOf } from "../bar/geometry.js";
import { barsOf } from "../bar/rows.js";
import { resolvePoint } from "../shared/value.js";
import type { RenderCtx } from "../types.js";

/** A mark on an axis a callout may name inside a frame: `x=<value>` or `y=<value>`. */
const AXIS_MARK = /^([xy])=(-?(?:\d+\.?\d*|\.\d+))$/;

/** O(1) The axis and value of an axis mark piece; undefined for any other piece. */
export function axisMarkOf(
  piece: string,
): { readonly axis: "x" | "y"; readonly value: number } | undefined {
  const m = AXIS_MARK.exec(piece);
  if (!m) return undefined;
  const value = Number(m[2]);
  return Number.isFinite(value) ? { axis: m[1] === "y" ? "y" : "x", value } : undefined;
}

const within = (v: number, [lo, hi]: readonly [number, number]): boolean =>
  v >= Math.min(lo, hi) && v <= Math.max(lo, hi);

/** O(1) Where a mark at `value` sits on the drawn axis: under the plot for x (on the line for a number line), left of it for y. */
function axisAnchor(frame: Frame, axis: "x" | "y", value: number): Pt | undefined {
  const range = axis === "x" ? frame.x.range : frame.y.range;
  if (!within(value, range)) return undefined;
  if (axis === "x") return { x: frame.px(value), y: frame.line ? frame.py(0) : frame.plot.bottom };
  return frame.line ? undefined : { x: frame.plot.left, y: frame.py(value) };
}

/** O(1) A pixel inside the plot, else undefined (a mark scrolled out of view gets a free badge). */
function inPlot(frame: Frame, p: Pt): Pt | undefined {
  const { left, right, top, bottom } = frame.plot;
  return Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    p.x >= left &&
    p.x <= right &&
    p.y >= top &&
    p.y <= bottom
    ? p
    : undefined;
}

/** O(1) The point a whole mark is named by: a point's dot, the middle of a segment or vector. */
function markAnchor(props: Props, frame: Frame, ctx: RenderCtx): Pt | undefined {
  const toPx = (value: unknown): Pt => {
    const p = resolvePoint(value, ctx);
    return { x: frame.px(p.x), y: frame.py(p.y) };
  };
  switch (props["type"]) {
    case "point":
      return inPlot(frame, toPx(props["at"]));
    case "segment":
    case "vector": {
      const a = toPx(props["from"]);
      const b = toPx(props["to"]);
      return inPlot(frame, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
    default:
      return undefined;
  }
}

/** O(rows) The end of the bar whose category is `piece`: its tip, centred across the bar; undefined when no row has that name. */
export function barRowAnchor(
  owner: Props | undefined,
  piece: string,
  frame: Frame | undefined,
  ctx: RenderCtx,
): Pt | undefined {
  if (owner === undefined || frame === undefined || owner["type"] !== "bar" || piece === "")
    return undefined;
  const bars = barsOf(owner, ctx);
  const index = bars.findIndex((bar) => bar.label === piece);
  const bar = bars[index];
  if (bar === undefined) return undefined;
  const geometry = geometryOf(frame, orientOf(owner), bars.length);
  const r = rectOf(geometry, index, bar.value);
  const tip =
    geometry.orient === "vertical"
      ? { x: r.x + r.width / 2, y: bar.value >= 0 ? r.y : r.y + r.height }
      : { x: bar.value >= 0 ? r.x + r.width : r.x, y: r.y + r.height / 2 };
  return inPlot(frame, tip);
}

/**
 * O(1) The end of a leader inside a plot: an axis mark (`x=2`) of the frame, or a point, segment or vector mark named
 * whole; undefined (a free badge) for anything else, or when the scene has no frame here. Never throws: a mark that
 * cannot be resolved at these params just loses its leader.
 */
export function plotAnchor(
  owner: Props | undefined,
  piece: string,
  ctx: RenderCtx,
): Pt | undefined {
  const frame = ctx.frame;
  if (owner === undefined || frame === undefined) return undefined;
  try {
    if (isFrameType(owner["type"])) {
      const mark = axisMarkOf(piece);
      return mark && axisAnchor(frame, mark.axis, mark.value);
    }
    return piece === "" ? markAnchor(owner, frame, ctx) : barRowAnchor(owner, piece, frame, ctx);
  } catch {
    return undefined;
  }
}
