import type { Box, Segment } from "../shared/boxes.js";

interface Span {
  readonly lo: number;
  readonly hi: number;
}

/** Space between two spans on one axis; negative when they overlap. */
const gapOf = (a: Span, b: Span): number => Math.max(b.lo - a.hi, a.lo - b.hi);
const xs = (b: Box): Span => ({ lo: b.x, hi: b.x + b.w });
const ys = (b: Box): Span => ({ lo: b.y, hi: b.y + b.h });

/** Where a connector crosses an axis: the middle of the shared span, so it runs straight; else each box's centre. */
function across(a: Span, b: Span): [number, number] {
  const lo = Math.max(a.lo, b.lo);
  const hi = Math.min(a.hi, b.hi);
  if (hi - lo >= 8) return [(lo + hi) / 2, (lo + hi) / 2];
  return [(a.lo + a.hi) / 2, (b.lo + b.hi) / 2];
}

/**
 * O(1) Connector between two boxes along the axis they are furthest apart on, from the facing side of one to the
 * facing side of the other; straight when the boxes share enough span on the other axis.
 */
export function link(a: Box, b: Box): Segment {
  if (gapOf(xs(a), xs(b)) >= gapOf(ys(a), ys(b))) {
    const right = a.x <= b.x;
    const [y1, y2] = across(ys(a), ys(b));
    return { x1: right ? a.x + a.w : a.x, y1, x2: right ? b.x : b.x + b.w, y2 };
  }
  const down = a.y <= b.y;
  const [x1, x2] = across(xs(a), xs(b));
  return { x1, y1: down ? a.y + a.h : a.y, x2, y2: down ? b.y : b.y + b.h };
}

/** The same connector drawn the other way, for a head at its start. */
export const reversed = (s: Segment): Segment => ({ x1: s.x2, y1: s.y2, x2: s.x1, y2: s.y1 });
