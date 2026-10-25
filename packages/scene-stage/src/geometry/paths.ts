import { STAGE_LIMITS } from "../schema.js";
import svgpath from "svgpath";
import type { Point } from "../types.js";

export interface Subpath {
  readonly points: readonly Point[];
  readonly closed: boolean;
}
const p = (x = 0, y = 0): Point => ({ x, y });
const lerp = (a: Point, b: Point, t: number): Point =>
  p(a.x * (1 - t) + b.x * t, a.y * (1 - t) + b.y * t);
function bezier(points: readonly Point[], t: number): Point {
  if (points.length === 1) return points[0] as Point;
  return bezier(
    points.slice(1).map((b, i) => lerp(points[i] as Point, b, t)),
    t,
  );
}
/** Normalizes SVG syntax through the SVG parser; samples each subpath separately. */
export function parsePath(source: string, resolution = 24): Subpath[] {
  if (source.length > 60000 || !Number.isInteger(resolution) || resolution < 2 || resolution > 4096)
    throw new Error("invalid path sampling budget");
  let count = 0;
  const path = svgpath(source).abs().unshort().unarc();
  const error: unknown = Reflect.get(path, "err");
  if (typeof error === "string" && error) throw new Error(`invalid stage path: ${error}`);
  const result: { points: Point[]; closed: boolean }[] = [];
  let current = p(),
    start = p();
  path.iterate((segment) => {
    const [rawCommand, ...args] = segment;
    const command = rawCommand.toUpperCase();
    if (!args.every(Number.isFinite)) throw new Error("non-finite stage path");
    count += command === "Z" ? 0 : ["M", "L", "V", "H"].includes(command) ? 1 : resolution;
    if (count > STAGE_LIMITS.points) throw new Error("path exceeds point budget");
    const at = (i: number): Point => p(args[i], args[i + 1]);
    if (command === "M") {
      current = at(0);
      start = current;
      result.push({ points: [current], closed: false });
    } else if (command === "Z") {
      const last = result.at(-1);
      if (last) last.closed = true;
      current = start;
    } else {
      const points = segmentPoints(command, args, current, resolution);
      result[result.length - 1]?.points.push(...points);
      current = points.at(-1) ?? current;
    }
  });
  return result;
}
function segmentPoints(
  command: string,
  args: readonly number[],
  current: Point,
  resolution: number,
): Point[] {
  if (command === "H") return [p(args[0], current.y)];
  if (command === "V") return [p(current.x, args[0])];
  if (command === "L") return [p(args[0], args[1])];
  const controls = [
    current,
    ...Array.from({ length: args.length / 2 }, (_, i) => p(args[i * 2], args[i * 2 + 1])),
  ];
  return Array.from({ length: resolution }, (_, i) => bezier(controls, (i + 1) / resolution));
}
const strings = new WeakMap<readonly Subpath[], string>(),
  lengths = new WeakMap<readonly Subpath[], number>();
export function pathString(paths: readonly Subpath[]): string {
  const prior = strings.get(paths);
  if (prior !== undefined) return prior;
  const value = paths
    .map(
      (path) =>
        path.points
          .map((point, i) => `${i ? "L" : "M"}${String(point.x)},${String(point.y)}`)
          .join(" ") + (path.closed ? " Z" : ""),
    )
    .join(" ");
  if (frozenPaths(paths)) strings.set(paths, value);
  return value;
}
export function pathLength(paths: readonly Subpath[]): number {
  const prior = lengths.get(paths);
  if (prior !== undefined) return prior;
  const value = paths.reduce(
    (total, path) =>
      total +
      path.points.reduce((sum, point, i) => {
        const last = i ? path.points[i - 1] : path.closed ? path.points.at(-1) : point;
        return sum + Math.hypot(point.x - (last?.x ?? 0), point.y - (last?.y ?? 0));
      }, 0),
    0,
  );
  if (frozenPaths(paths)) lengths.set(paths, value);
  return value;
}
/** Arc-length correspondences keep holes and winding; structural changes need a different operation. */
export function correspond(
  a: readonly Subpath[],
  b: readonly Subpath[],
  samples = 64,
): { from: number[][][]; to: number[][][] } {
  if (a.length !== b.length || a.some((p, i) => p.closed !== b[i]?.closed))
    throw new Error("path topology differs; separate and rebuild explicitly");
  if (samples < 2 || samples > 4096) throw new Error("invalid path sampling budget");
  if ([...a, ...b].reduce((sum, p) => sum + p.points.length, 0) > STAGE_LIMITS.points)
    throw new Error("path correspondence exceeds point budget");
  let count = 0;
  const pairs = a.map((source, i) => {
    const target = alignWinding(source, b[i] as Subpath),
      x = measure(source),
      y = measure(target);
    const uniform = Array.from({ length: samples }, (_, j) => j / (samples - 1));
    const knots = [...new Set([...uniform, ...x.knots, ...y.knots])].toSorted((a, b) => a - b);
    count += knots.length * 2;
    if (knots.length > 4096 || count > STAGE_LIMITS.points)
      throw new Error("path correspondence exceeds sampling budget");
    return { from: atKnots(x, knots), to: atKnots(y, knots) };
  });
  return { from: pairs.map((p) => p.from), to: pairs.map((p) => p.to) };
}
interface Measured {
  points: readonly Point[];
  lengths: readonly number[];
  knots: readonly number[];
  total: number;
}
function measure(path: Subpath): Measured {
  const points = [...path.points, ...(path.closed ? path.points.slice(0, 1) : [])];
  if (points.length < 2) throw new Error("invalid path sampling budget");
  const lengths = [0];
  points.slice(1).forEach((p, i) => {
    lengths.push(
      (lengths.at(-1) ?? 0) + Math.hypot(p.x - (points[i]?.x ?? 0), p.y - (points[i]?.y ?? 0)),
    );
  });
  const total = lengths.at(-1) ?? 0;
  return { points, lengths, total, knots: total ? lengths.map((n) => n / total) : [0, 1] };
}
function atKnots(path: Measured, knots: readonly number[]): number[][] {
  let end = 1;
  return knots.map((t) => {
    const d = t * path.total;
    while (end < path.lengths.length - 1 && (path.lengths[end] ?? 0) < d) end++;
    const lo = path.lengths[end - 1] ?? 0,
      span = (path.lengths[end] ?? 0) - lo;
    const q = lerp(
      path.points[end - 1] as Point,
      path.points[end] as Point,
      span ? (d - lo) / span : 0,
    );
    return [q.x, q.y];
  });
}
function winding(path: Subpath): number {
  return path.points.reduce((sum, p, i) => {
    const q = path.points[(i + 1) % path.points.length] as Point;
    return sum + p.x * q.y - q.x * p.y;
  }, 0);
}
function alignWinding(source: Subpath, target: Subpath): Subpath {
  if (!source.closed || winding(source) * winding(target) >= 0) return target;
  return { ...target, points: [...target.points].reverse() };
}

export function frozenPaths(paths: readonly Subpath[]): boolean {
  return (
    Object.isFrozen(paths) &&
    paths.every(
      (p) => Object.isFrozen(p) && Object.isFrozen(p.points) && p.points.every(Object.isFrozen),
    )
  );
}
