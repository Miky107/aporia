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
