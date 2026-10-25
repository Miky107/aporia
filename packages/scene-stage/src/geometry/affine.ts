import type { Bounds, Matrix2, Point } from "../types.js";

export const IDENTITY: Matrix2 = [1, 0, 0, 1, 0, 0];
export function multiply(a: Matrix2, b: Matrix2): Matrix2 {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}
export function transform(matrix: Matrix2, point: Point): Point {
  return {
    x: matrix[0] * point.x + matrix[2] * point.y + matrix[4],
    y: matrix[1] * point.x + matrix[3] * point.y + matrix[5],
  };
}
export function inverse(m: Matrix2): Matrix2 | undefined {
  const d = m[0] * m[3] - m[1] * m[2];
  if (Math.abs(d) < 1e-12) return undefined;
  return [
    m[3] / d,
    -m[1] / d,
    -m[2] / d,
    m[0] / d,
    (m[2] * m[5] - m[3] * m[4]) / d,
    (m[1] * m[4] - m[0] * m[5]) / d,
  ];
}
export function bounds(points: readonly Point[]): Bounds {
  if (!points.length) return { x: 0, y: 0, width: 0, height: 0 };
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
export function corners(b: Bounds): Point[] {
  return [
    { x: b.x, y: b.y },
    { x: b.x + b.width, y: b.y },
    { x: b.x + b.width, y: b.y + b.height },
    { x: b.x, y: b.y + b.height },
  ];
}
export function poseMatrix(p: Readonly<Record<string, unknown>>): Matrix2 {
  const r = (Number(p["rotate"] ?? 0) * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r);
  const x = Number(p["scaleX"] ?? 1),
    y = Number(p["scaleY"] ?? 1);
  const pose: Matrix2 = [c * x, s * x, -s * y, c * y, Number(p["x"] ?? 0), Number(p["y"] ?? 0)];
  return Array.isArray(p["affine"]) ? multiply(pose, p["affine"] as unknown as Matrix2) : pose;
}
export function growthMatrix(b: Bounds, growth: number, origin = "center"): Matrix2 {
  const x = b.x + b.width * (origin === "left" ? 0 : origin === "right" ? 1 : 0.5),
    y = b.y + b.height * (origin === "top" ? 0 : origin === "bottom" ? 1 : 0.5);
  return [growth, 0, 0, growth, x * (1 - growth), y * (1 - growth)];
}
