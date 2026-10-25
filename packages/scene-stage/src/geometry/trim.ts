import type { Point } from "../types.js";
import { immutable } from "@aporia/scene-runtime/motion";
import { frozenPaths, pathLength, type Subpath } from "./paths.js";
const frames = new WeakMap<
  readonly Subpath[],
  { start: number; end: number; paths: readonly Subpath[] }
>();

/** Arc-length clipping preserves separate contours and never joins a hole to its boundary. */
export function trimPaths(
  paths: readonly Subpath[],
  start: number,
  end: number,
): readonly Subpath[] {
  if (start === 0 && end === 1) return paths;
  const prior = frames.get(paths);
  if (prior?.start === start && prior.end === end) return prior.paths;
  const result = clipPaths(paths, start, end);
  if (frozenPaths(paths)) frames.set(paths, { start, end, paths: immutable(result) });
  return result;
}
function clipPaths(paths: readonly Subpath[], start: number, end: number): readonly Subpath[] {
  const total = pathLength(paths),
    from = total * start,
    to = total * end;
  let offset = 0;
  return paths.flatMap((path) => {
    const length = pathLength([path]),
      lo = Math.max(0, from - offset),
      hi = Math.min(length, to - offset);
    offset += length;
    if (hi <= lo) return [];
    return lo === 0 && hi === length ? [path] : [trimContour(path, lo, hi)];
  });
}
function trimContour(path: Subpath, from: number, to: number): Subpath {
  const points: Point[] = [];
  let offset = 0;
  const count = path.points.length + (path.closed ? 1 : 0);
  for (let i = 1; i < count; i += 1) {
    const a = path.points[i - 1] as Point,
      b = path.points[i % path.points.length] as Point;
    const length = Math.hypot(b.x - a.x, b.y - a.y),
      lo = Math.max(from, offset),
      hi = Math.min(to, offset + length);
    if (hi > lo) {
      if (!points.length) points.push(at(a, b, (lo - offset) / length));
      points.push(at(a, b, (hi - offset) / length));
    }
    offset += length;
  }
  return { points, closed: false };
}
const at = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
