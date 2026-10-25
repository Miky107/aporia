import type { VNode } from "@aporia/scene-runtime/vdom";
import type { Bounds, Matrix2, Point } from "../types.js";
import { bounds, corners, transform } from "../geometry/affine.js";
import { pathBounds } from "../geometry/path-bounds.js";

export interface SvgViewport {
  readonly width: number;
  readonly height: number;
}
/** SVG lengths resolve percentages against the current viewport, never against a guessed font. */
export function svgLength(value: unknown, extent: number, fallback = 0): number {
  if (value === undefined) return fallback;
  if (typeof value !== "number" && typeof value !== "string") throw new Error("invalid SVG length");
  const raw = String(value).trim();
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:px|%)?$/i.test(raw))
    throw new Error("SVG geometry requires numeric, px or percentage lengths");
  const result = Number(raw.replace(/px|%$/i, "")) * (raw.endsWith("%") ? extent / 100 : 1);
  if (!Number.isFinite(result)) throw new Error("nonfinite SVG length");
  return result;
}
type Measure = (node: VNode, m: Matrix2, viewport: SvgViewport) => Bounds;
const SHAPES: Readonly<Record<string, Measure>> = {
  path: (n, m) => pathBounds(String(n.attrs["d"] ?? ""), m),
  rect: rectangle,
  circle: oval,
  ellipse: oval,
  line: line,
  polyline: polygon,
  polygon,
};
export function svgShapeBounds(node: VNode, m: Matrix2, viewport: SvgViewport): Bounds | undefined {
  return SHAPES[node.tag]?.(node, m, viewport);
}
function lengths(node: VNode, viewport: SvgViewport) {
  return {
    x: (name: string) => svgLength(node.attrs[name], viewport.width),
    y: (name: string) => svgLength(node.attrs[name], viewport.height),
  };
}
function rectangle(node: VNode, m: Matrix2, viewport: SvgViewport): Bounds {
  const { x, y } = lengths(node, viewport);
  return bounds(
    corners({ x: x("x"), y: y("y"), width: x("width"), height: y("height") }).map((p) =>
      transform(m, p),
    ),
  );
}
function oval(node: VNode, m: Matrix2, viewport: SvgViewport): Bounds {
  const { x, y } = lengths(node, viewport),
    radius = svgLength(node.attrs["r"], Math.hypot(viewport.width, viewport.height) / Math.SQRT2),
    rx = node.tag === "circle" ? radius : x("rx"),
    ry = node.tag === "circle" ? radius : y("ry");
  return ellipse(m, { x: x("cx"), y: y("cy") }, { x: rx, y: ry });
}
function line(node: VNode, m: Matrix2, viewport: SvgViewport): Bounds {
  const { x, y } = lengths(node, viewport);
  return bounds(
    [
      { x: x("x1"), y: y("y1") },
      { x: x("x2"), y: y("y2") },
    ].map((p) => transform(m, p)),
  );
}
function polygon(node: VNode, m: Matrix2): Bounds {
  const values = String(node.attrs["points"] ?? "")
    .trim()
    .split(/[ ,\s]+/)
    .filter(Boolean)
    .map(Number);
  if (values.length % 2 || !values.every(Number.isFinite)) throw new Error("invalid SVG points");
  return bounds(
    Array.from({ length: values.length / 2 }, (_, i) =>
      transform(m, { x: values[2 * i] ?? 0, y: values[2 * i + 1] ?? 0 }),
    ),
  );
}
function ellipse(m: Matrix2, center: Point, radius: Point): Bounds {
  if (radius.x < 0 || radius.y < 0) throw new Error("negative SVG radius");
  const c = transform(m, center),
    dx = Math.hypot(m[0] * radius.x, m[2] * radius.y),
    dy = Math.hypot(m[1] * radius.x, m[3] * radius.y);
  return { x: c.x - dx, y: c.y - dy, width: 2 * dx, height: 2 * dy };
}
