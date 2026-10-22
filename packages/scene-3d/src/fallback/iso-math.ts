import type { Vector3 } from "three";

export interface P2 {
  readonly x: number;
  readonly y: number;
}

const COS30 = Math.cos(Math.PI / 6);
const SIN30 = 0.5;

/** Screen point (y down) of a world point. */
export const project = (p: Vector3): P2 => ({
  x: (p.x - p.z) * COS30,
  y: (p.x + p.z) * SIN30 - p.y,
});

/** Larger is nearer the viewer. */
export const depthOf = (p: Vector3): number => p.x + p.y + p.z;

const cross = (o: P2, a: P2, b: P2): number =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** O(n log n) Convex hull (Andrew's monotone chain). */
export function hull(points: readonly P2[]): P2[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: readonly P2[]): P2[] =>
    list.reduce<P2[]>((acc, p) => {
      const out = [...acc];
      while (out.length >= 2 && cross(out[out.length - 2] as P2, out[out.length - 1] as P2, p) <= 0)
        out.pop();
      return [...out, p];
    }, []);
  const lower = half(sorted);
  const upper = half([...sorted].reverse());
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

export const round = (v: number): string => String(Math.round(v * 100) / 100);
