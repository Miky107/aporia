import type { MotionFrame } from "@aporia/scene-runtime/motion";
import type { Bounds, MathGraphic, Matrix2 } from "../types.js";
import { bounds, corners, IDENTITY, transform } from "../geometry/affine.js";
import { mathParts } from "../render/math-parts.js";
import { mathGeometry, type MathGeometry } from "./geometry.js";
interface Measurement {
  readonly id: string;
  readonly size: number;
  readonly pose: MotionFrame;
  readonly matrix?: Matrix2;
  readonly memo?: object;
  readonly viewport?: { readonly width: number; readonly height: number };
}
interface Cached {
  readonly key: string;
  readonly geometry: MathGeometry;
}
const memo = new WeakMap<object, Map<MathGraphic, Map<string, readonly Cached[]>>>();
/** Reuse the rendered part transforms so group anchors include every moved descendant and exact curved ink. */
export function graphicBounds(graphic: MathGraphic, options: Measurement, part?: string): Bounds {
  const geometry = measuredGeometry(graphic, options);
  if (part) {
    const box = geometry.partBounds[part];
    if (!box) throw new Error(`stage part has no measurable geometric ink: ${options.id}.${part}`);
    return box;
  }
  if (geometry.ink.length) return bounds(geometry.ink.flatMap((ink) => corners(ink.bounds)));
  return bounds(
    corners({
      x: 0,
      y: 0,
      width: graphic.width * options.size,
      height: graphic.height * options.size,
    }).map((p) => transform(options.matrix ?? IDENTITY, p)),
  );
}
function measuredGeometry(graphic: MathGraphic, o: Measurement): MathGeometry {
  const cache = cacheFor(graphic, o),
    key = JSON.stringify([o.size, o.matrix ?? IDENTITY, o.viewport]);
  const prior = cache?.get(o.id)?.find((entry) => entry.key === key);
  if (prior) return prior.geometry;
  const view = String(
      graphic.tree.attrs["viewBox"] ?? `0 0 ${String(graphic.width)} ${String(graphic.height)}`,
    )
      .trim()
      .split(/[ ,]+/)
      .map(Number),
    unit = graphic.width / Number(view[2]),
    tree = mathParts(graphic.tree, o.id, o.pose, { graphic, size: o.size }),
    viewport = o.viewport ?? { width: graphic.width * o.size, height: graphic.height * o.size },
    geometry = mathGeometry(tree, unit, o.matrix ?? IDENTITY, viewport);
  // Keep only local/world variants for an object within one immutable render context.
  cache?.set(o.id, [
    { key, geometry },
    ...(cache.get(o.id) ?? []).filter((entry) => entry.key !== key).slice(0, 1),
  ]);
  return geometry;
}
function cacheFor(
  graphic: MathGraphic,
  o: Measurement,
): Map<string, readonly Cached[]> | undefined {
  if (!o.memo) return undefined;
  let graphics = memo.get(o.memo);
  if (!graphics) {
    graphics = new Map();
    memo.set(o.memo, graphics);
  }
  let result = graphics.get(graphic);
  if (!result) {
    result = new Map();
    graphics.set(graphic, result);
  }
  return result;
}
