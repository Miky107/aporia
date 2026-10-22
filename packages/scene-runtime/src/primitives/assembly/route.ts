import type { Box } from "../shared/boxes.js";
import type { Pt } from "./geometry.js";

/** Pixels a leader keeps clear of a box it passes, and the slack that lets it touch the box it ends on. */
const CLEAR = 3;

/** O(1) Whether the segment a-b passes through the inside of `box` (Liang-Barsky clipping). */
export function crosses(a: Pt, b: Pt, box: Box): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const edges: readonly (readonly [number, number])[] = [
    [-dx, a.x - box.x],
    [dx, box.x + box.w - a.x],
    [-dy, a.y - box.y],
    [dy, box.y + box.h - a.y],
  ];
  let lo = 0;
  let hi = 1;
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q <= 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) lo = Math.max(lo, t);
    else hi = Math.min(hi, t);
    if (lo >= hi) return false;
  }
  return true;
}

const inside = (p: Pt, box: Box): boolean =>
  p.x >= box.x - CLEAR &&
  p.x <= box.x + box.w + CLEAR &&
  p.y >= box.y - CLEAR &&
  p.y <= box.y + box.h + CLEAR;

/** O(1) The box grown by CLEAR on every side, so a leader passing it keeps some air. */
const grown = (box: Box): Box => ({
  x: box.x - CLEAR,
  y: box.y - CLEAR,
  w: box.w + 2 * CLEAR,
  h: box.h + 2 * CLEAR,
});

/** O(points x boxes) Whether a polyline runs through any box. */
const blocked = (points: readonly Pt[], boxes: readonly Box[]): boolean =>
  points.slice(1).some((b, i) => boxes.some((box) => crosses(points[i] as Pt, b, box)));

/**
 * O(boxes) The leader from a badge at `from` to its anchor `to`, clear of the other drawn boxes: straight when nothing is
 * in the way; else down the gutter at `gutterX` and across at the anchor's height; else across at the badge's height and
 * down beside the anchor. Straight when every way is blocked.
 */
export function routeOf(from: Pt, to: Pt, obstacles: readonly Box[], gutterX: number): Pt[] {
  const boxes = obstacles.filter((box) => !inside(to, box)).map(grown);
  const side = Math.sign(from.x - to.x) || 1;
  const nearX = to.x + side * 2 * CLEAR;
  const candidates: Pt[][] = [
    [from, to],
    [from, { x: gutterX, y: from.y }, { x: gutterX, y: to.y }, to],
    [from, { x: nearX, y: from.y }, { x: nearX, y: to.y }, to],
    ...aroundRoutes(from, to, boxes, { gutterX, nearX }),
  ];
  return candidates.find((points) => !blocked(points, boxes)) ?? [from, to];
}

/**
 * O(boxes) Routes that pass over or under each box the straight leader runs through: down the gutter to just above (or
 * below) that box, across beside the anchor, and in at the anchor's height.
 */
function aroundRoutes(
  from: Pt,
  to: Pt,
  boxes: readonly Box[],
  xs: { gutterX: number; nearX: number },
): Pt[][] {
  const lanes = boxes
    .filter((box) => crosses(from, to, box))
    .flatMap((box) => [box.y - 1, box.y + box.h + 1]);
  return lanes.map((y) => [
    from,
    { x: xs.gutterX, y: from.y },
    { x: xs.gutterX, y },
    { x: xs.nearX, y },
    { x: xs.nearX, y: to.y },
    to,
  ]);
}
