import { ellipsize } from "../shared/ellipsis.js";
import { CHAR_W } from "../text-frame/layout.js";

const GAP = 8;
const EDGE = 4;
/** Height of the 12px label above its baseline. */
const ASCENT = 12;

export interface LabelPlacement {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly anchor: "start" | "end";
}

/** Right of the tip; flipped to its left when the right edge is in the way; pushed in when the left edge is. */
function horizontal(tipX: number, width: number, w: number): Pick<LabelPlacement, "x" | "anchor"> {
  const right = tipX + GAP;
  const placed: Pick<LabelPlacement, "x" | "anchor"> =
    right + w <= width - EDGE
      ? { x: right, anchor: "start" }
      : { x: Math.min(tipX - GAP, width - EDGE), anchor: "end" };
  const left = placed.anchor === "start" ? placed.x : placed.x - w;
  return left < EDGE ? { x: EDGE, anchor: "start" } : placed;
}

/** Above the tip; below it when there is no room above; the baseline stays inside the canvas. */
function vertical(tipY: number, height: number): number {
  const above = tipY - GAP;
  const y = above - ASCENT < EDGE ? tipY + GAP + ASCENT : above;
  return Math.min(Math.max(y, ASCENT), height - EDGE);
}

/**
 * Where a vector's label sits: beside its tip, flipped to the left at the right edge, below the tip when there is no room
 * above, always inside the canvas. The text is cut to the canvas width. Undefined for an empty label. O(n).
 */
export function placeLabel(
  label: string,
  tip: { x: number; y: number },
  width: number,
  height: number,
): LabelPlacement | undefined {
  const text = ellipsize(label, Math.floor((width - 2 * EDGE) / CHAR_W));
  if (text === "") return undefined;
  return { text, ...horizontal(tip.x, width, text.length * CHAR_W), y: vertical(tip.y, height) };
}

/** Shafts shorter than this keep the label beside the tip: there is no middle to label. */
const MIN_SHAFT = 2 * GAP + ASCENT;

interface Ends {
  readonly from: { x: number; y: number };
  readonly to: { x: number; y: number };
}
interface Canvas {
  readonly width: number;
  readonly height: number;
}

/** O(1) The label's x kept inside the canvas, keeping its anchor side. */
function clampedX(
  x: number,
  w: number,
  endAnchored: boolean,
  width: number,
): Pick<LabelPlacement, "x" | "anchor"> {
  const left = endAnchored ? x - w : x;
  const inside = Math.min(Math.max(left, EDGE), width - EDGE - w);
  return { x: endAnchored ? inside + w : inside, anchor: endAnchored ? "end" : "start" };
}

/** O(n) The label beside the shaft's middle, on its upper side; falls back to the tip below `minShaft` pixels. */
function along(
  label: string,
  { from, to }: Ends,
  { width, height }: Canvas,
  minShaft: number,
): LabelPlacement | undefined {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < minShaft || length === 0) return placeLabel(label, to, width, height);
  const text = ellipsize(label, Math.floor((width - 2 * EDGE) / CHAR_W));
  if (text === "") return undefined;
  const flip = dx / length > 0 || (dx === 0 && dy < 0) ? 1 : -1;
  const ox = (flip * dy) / length;
  const oy = (-flip * dx) / length;
  const mx = (from.x + to.x) / 2 + ox * GAP;
  const my = (from.y + to.y) / 2 + oy * GAP;
  const baseline = oy > 0 ? my + ASCENT : my;
  const y = Math.min(Math.max(baseline, ASCENT + EDGE), height - EDGE);
  return { text, ...clampedX(mx, text.length * CHAR_W, ox < 0, width), y };
}

/**
 * Where a vector's label sits along its shaft: beside the midpoint, on the upper side of the shaft (above a
 * rising arrow, left of a vertical one), so it never sits on the tip where a point and its label usually are. Short
 * arrows fall back to `placeLabel`. Clamped inside the canvas. O(n).
 */
export const placeLabelAlong = (
  label: string,
  ends: Ends,
  width: number,
  height: number,
): LabelPlacement | undefined => along(label, ends, { width, height }, MIN_SHAFT);

/** O(n) As `placeLabelAlong`, for a segment: any shaft with a direction keeps its label beside its middle. */
export const placeLabelBesideSegment = (
  label: string,
  ends: Ends,
  width: number,
  height: number,
): LabelPlacement | undefined => along(label, ends, { width, height }, 1);
