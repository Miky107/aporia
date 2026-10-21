import type { Segment } from "../shared/boxes.js";

/** An axis-aligned rectangle, the footprint of a box or of a label. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Average advance of the 10px UI text the relation labels use. */
const LABEL_CHAR = 5.6;
const LABEL_H = 12;
/** Fractions along an edge tried in order: its midpoint first, then nearer to either end. */
const STEPS = [0.5, 0.35, 0.65, 0.2, 0.8] as const;

/** O(1) Footprint of a relation label centred on (x, y), with a small margin. */
export function labelBox(x: number, y: number, text: string): Rect {
  const w = text.length * LABEL_CHAR;
  return { x: x - w / 2 - 2, y: y - 9, w: w + 4, h: LABEL_H };
}

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const hitsOf = (r: Rect, obstacles: readonly Rect[]): number =>
  obstacles.filter((o) => overlaps(r, o)).length;

/**
 * O(E) Anchor of an edge's label: the first step along the edge whose label clears every box and every earlier label,
 * else the step with the fewest collisions.
 */
export function edgeLabelAt(
  segment: Segment,
  text: string,
  obstacles: readonly Rect[],
): { x: number; y: number } {
  const scored = STEPS.map((t) => {
    const p = {
      x: segment.x1 + (segment.x2 - segment.x1) * t,
      y: segment.y1 + (segment.y2 - segment.y1) * t,
    };
    return { p, hits: hitsOf(labelBox(p.x, p.y, text), obstacles) };
  });
  const clear = scored.find((s) => s.hits === 0);
  return (clear ?? scored.reduce((best, s) => (s.hits < best.hits ? s : best))).p;
}
