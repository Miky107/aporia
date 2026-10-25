import { IDENTITY, multiply } from "./affine.js";
import type { Matrix2 } from "../types.js";

export function svgMatrix(source: string): Matrix2 {
  if (source.replace(/([A-Za-z]+)\s*\(([^)]*)\)/g, "").trim())
    throw new Error("invalid SVG transform syntax");
  let m = IDENTITY;
  for (const match of source.matchAll(/([A-Za-z]+)\s*\(([^)]*)\)/g)) {
    const a = (match[2] ?? "")
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (a.some((v) => !Number.isFinite(v))) throw new Error("invalid SVG transform");
    m = multiply(m, operation(match[1] ?? "", a));
  }
  return m;
}
const OPERATIONS: Readonly<Record<string, (a: readonly number[]) => Matrix2>> = {
  translate: (a) => [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0],
  scale: (a) => [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0],
  skewX: (a) => [1, 0, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 1, 0, 0],
  skewY: (a) => [1, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0],
  rotate: (a) => rotation(a),
};
function operation(name: string, a: readonly number[]): Matrix2 {
  if (name === "matrix" && a.length === 6) return a as unknown as Matrix2;
  const op = OPERATIONS[name];
  if (!op) throw new Error("unsupported SVG transform");
  return op(a);
}
function rotation(a: readonly number[]): Matrix2 {
  const angle = ((a[0] ?? 0) * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle),
    x = a[1] ?? 0,
    y = a[2] ?? 0;
  return [c, s, -s, c, x - c * x + s * y, y - s * x - c * y];
}
