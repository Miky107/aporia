import type { Pair } from "../../props/read.js";
import type { RenderCtx } from "../types.js";

/** O(points) The reader's polylines: arrays of finite [x, y] pairs; anything else is dropped. */
export function strokesOf(value: unknown): Pair[][] {
  if (!Array.isArray(value)) return [];
  return (value as unknown[]).flatMap((stroke) => {
    if (!Array.isArray(stroke)) return [];
    const points = (stroke as unknown[]).filter(
      (p): p is Pair =>
        Array.isArray(p) &&
        p.length === 2 &&
        p.every((v) => typeof v === "number" && Number.isFinite(v)),
    );
    return points.length > 0 ? [points] : [];
  });
}

/** O(1) Pixels of a stroke point: model coordinates through the frame, else fractions (0..1) of the region. */
export function pixelOf(point: Pair, ctx: RenderCtx): Pair {
  const [x, y] = point;
  if (ctx.frame) return [ctx.frame.px(x), ctx.frame.py(y)];
  return [x * ctx.width, y * ctx.height];
}

/** O(points) Bounding box [x1, y1, x2, y2] of every stroke in its own coordinates; empty without strokes. */
export function bboxOf(strokes: readonly (readonly Pair[])[]): number[] {
  const points = strokes.flat();
  if (points.length === 0) return [];
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
