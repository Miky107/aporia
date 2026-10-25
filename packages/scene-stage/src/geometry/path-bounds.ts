import svgpath from "svgpath";
import { bounds, transform, IDENTITY } from "./affine.js";
import type { Bounds, Matrix2, Point } from "../types.js";

const point = (x = 0, y = 0): Point => ({ x, y });
function roots(a: number, b: number, c: number): number[] {
  if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? [] : [-c / b];
  const d = b * b - 4 * a * c;
  if (d < 0) return [];
  return [(-b + Math.sqrt(d)) / (2 * a), (-b - Math.sqrt(d)) / (2 * a)];
}
function curve(points: readonly Point[], t: number): Point {
  if (points.length === 1) return points[0] as Point;
  return curve(
    points
      .slice(1)
      .map((p, i) =>
        point((points[i]?.x ?? 0) * (1 - t) + p.x * t, (points[i]?.y ?? 0) * (1 - t) + p.y * t),
      ),
    t,
  );
}
function extrema(points: readonly Point[]): Point[] {
  const ts = [0, 1];
  for (const axis of ["x", "y"] as const) {
    const [p = 0, q = 0, r = 0, s = 0] = points.map((p) => p[axis]);
    if (points.length === 3) ts.push(...roots(0, 2 * (p - 2 * q + r), 2 * (q - p)));
    if (points.length === 4)
      ts.push(...roots(3 * (-p + 3 * q - 3 * r + s), 6 * (p - 2 * q + r), 3 * (q - p)));
  }
  return ts.filter((t) => t >= 0 && t <= 1).map((t) => curve(points, t));
}
/** Exact polynomial extrema after affine transformation; arcs use the parser's cubic conversion. */
export function pathBounds(source: string, matrix: Matrix2 = IDENTITY): Bounds {
  let current = point(),
    start = point();
  const points: Point[] = [];
  const path = svgpath(source).abs().unshort().unarc();
  const error: unknown = Reflect.get(path, "err");
  if (typeof error === "string" && error) throw new Error(`invalid SVG path: ${error}`);
  path.iterate((segment) => {
    const [rawName, ...args] = segment;
    const name = rawName.toUpperCase();
    if (name === "M") {
      current = point(args[0], args[1]);
      start = current;
      points.push(transform(matrix, current));
      return;
    }
    if (name === "Z") {
      current = start;
      points.push(transform(matrix, start));
      return;
    }
    const controls = [
      current,
      ...Array.from({ length: args.length / 2 }, (_, i) => point(args[2 * i], args[2 * i + 1])),
    ];
    if (name === "H") controls.splice(1, controls.length - 1, point(args[0], current.y));
    if (name === "V") controls.splice(1, controls.length - 1, point(current.x, args[0]));
    points.push(...extrema(controls.map((p) => transform(matrix, p))));
    current = controls.at(-1) ?? current;
  });
  if (points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y)))
    throw new Error("nonfinite SVG path geometry");
  return bounds(points);
}
