import type { Sample } from "../../model/index.js";
import { RenderError, oneOf, type Props } from "../../props/read.js";
import { resolveValue } from "../shared/value.js";
import type { RenderCtx } from "../types.js";

/** Polygons need at least this many vertices to enclose an area. */
export const MIN_POINTS = 3;
/** Upper bound of polygon vertices, the same as the catalog's `points` schema. */
export const MAX_POINTS = 64;

export type ShapeKind = "circle" | "polygon";

/** `circle` unless the prop names the polygon; the schema allows only these two. */
export const kindOf = (props: Props): ShapeKind =>
  oneOf(props["kind"], ["circle", "polygon"], "circle");

/** A coordinate: a finite number, a derived reference or an expression over `$params`. Throws on anything else. */
function finiteNumber(value: unknown, what: string, ctx: RenderCtx): number {
  const n = typeof value === "number" ? value : resolveValue(value, ctx);
  if (!Number.isFinite(n)) throw new RenderError(`${what} must be a finite number`);
  return n;
}

/** A model point `[x, y]` whose coordinates pass `finiteNumber`. */
function pairOf(value: unknown, what: string, ctx: RenderCtx): Sample {
  if (!Array.isArray(value) || value.length !== 2) throw new RenderError(`${what} must be [x, y]`);
  const [x, y] = value as unknown[];
  return { x: finiteNumber(x, `${what} x`, ctx), y: finiteNumber(y, `${what} y`, ctx) };
}

/** The circle's center in model units. */
export const centerOf = (props: Props, ctx: RenderCtx): Sample =>
  pairOf(props["center"], "shape center", ctx);

/** The circle's radius in model units; zero and negative radii are rejected. */
export function radiusOf(props: Props, ctx: RenderCtx): number {
  const radius = finiteNumber(props["radius"], "shape radius", ctx);
  if (radius <= 0) throw new RenderError("shape radius must be greater than 0");
  return radius;
}

/**
 * The polygon's vertices in model units. The count is not checked here, so a short list derives an area of 0;
 * the renderer rejects it. O(n) in the vertices.
 */
export function verticesOf(props: Props, ctx: RenderCtx): Sample[] {
  const list = props["points"];
  if (!Array.isArray(list)) throw new RenderError("shape points must be a list of [x, y] pairs");
  if (list.length > MAX_POINTS)
    throw new RenderError(`shape takes at most ${String(MAX_POINTS)} points`);
  return list.map((pair, i) => pairOf(pair, `shape point ${String(i)}`, ctx));
}

/** pi r^2. */
export const circleArea = (radius: number): number => Math.PI * radius * radius;

/** Shoelace area of the polygon; 0 below three vertices. O(n). */
export function shoelace(vertices: readonly Sample[]): number {
  if (vertices.length < MIN_POINTS) return 0;
  const twiceArea = vertices.reduce((sum, a, i) => {
    const b = vertices[(i + 1) % vertices.length];
    return b ? sum + a.x * b.y - b.x * a.y : sum;
  }, 0);
  return Math.abs(twiceArea) / 2;
}

/** The area the derived `area` reports: pi r^2 for a circle, shoelace for a polygon. */
export function areaOf(props: Props, ctx: RenderCtx): number {
  return kindOf(props) === "polygon"
    ? shoelace(verticesOf(props, ctx))
    : circleArea(radiusOf(props, ctx));
}
