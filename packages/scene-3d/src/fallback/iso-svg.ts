import type { Space3dProps } from "@aporia/core/generated";
import type { Scope } from "../api.js";
import { checkSpace3dLimits } from "../scene/limits.js";
import { isoItems, type IsoItem } from "./iso-items.js";
import { round } from "./iso-math.js";

/** Space around the drawing, in SVG units, so strokes and labels are not clipped at the edge. */
const MARGIN = 8;

interface Box {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/** O(points) Screen-space bounds of every drawable; a zero box when there is nothing to draw. */
function boundsOf(items: readonly IsoItem[]): Box {
  const all = items.flatMap((item) => item.points);
  if (all.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return all.reduce<Box>(
    (box, p) => ({
      minX: Math.min(box.minX, p.x),
      minY: Math.min(box.minY, p.y),
      maxX: Math.max(box.maxX, p.x),
      maxY: Math.max(box.maxY, p.y),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );
}

/**
 * O(objects + generated vertices log vertices) Static isometric SVG of the spec under `scope`, `width` by `height`
 * CSS pixels. Throws `Space3dLimitError` when the spec is over budget. Output is deterministic for the same input.
 */
export function toIsoSvg(props: Space3dProps, scope: Scope, width: number, height: number): string {
  checkSpace3dLimits(props, scope);
  const items = isoItems(props, scope);
  const box = boundsOf(items);
  const viewBox = [
    box.minX - MARGIN,
    box.minY - MARGIN,
    box.maxX - box.minX + 2 * MARGIN,
    box.maxY - box.minY + 2 * MARGIN,
  ]
    .map((v) => round(v))
    .join(" ");
  const body = items.map((item) => item.svg).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${round(width)}" height="${round(height)}" viewBox="${viewBox}">${body}</svg>`;
}
