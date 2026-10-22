import type { Sample } from "../../model/index.js";

/** An axis-aligned box in pixels. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** A straight stroke in pixels. */
export type Stroke = readonly [Sample, Sample];

const inside = (box: Box, p: Sample): boolean =>
  p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom;

const cross = (o: Sample, a: Sample, b: Sample): number =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** O(1) Whether two segments properly cross or touch. */
function segmentsMeet(a: Sample, b: Sample, c: Sample, d: Sample): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return d1 * d2 <= 0 && d3 * d4 <= 0 && !(d1 === 0 && d2 === 0 && d3 === 0 && d4 === 0);
}

/** O(1) Whether a stroke passes through a box: an end inside it, or crossing one of its edges. */
export function boxHitsStroke(box: Box, [a, b]: Stroke): boolean {
  if (inside(box, a) || inside(box, b)) return true;
  const corners: Sample[] = [
    { x: box.left, y: box.top },
    { x: box.right, y: box.top },
    { x: box.right, y: box.bottom },
    { x: box.left, y: box.bottom },
  ];
  return corners.some((c, i) => segmentsMeet(a, b, c, corners[(i + 1) % 4] ?? c));
}

/** O(points) The consecutive strokes of a polyline, skipping gaps where a point is not finite. */
export function strokesOf(points: readonly Sample[]): Stroke[] {
  const strokes: Stroke[] = [];
  points.forEach((p, i) => {
    const q = points[i + 1];
    if (q && [p.x, p.y, q.x, q.y].every(Number.isFinite)) strokes.push([p, q]);
  });
  return strokes;
}
