import type { Bounds, Point } from "../types.js";
import type { StageNode } from "../schema.js";

/** Positions siblings using their measured transformed bounds, rather than text/shape counts. */
export function layoutOffsets(
  node: StageNode,
  children: readonly StageNode[],
  box: (id: string) => Bounds,
  available = Infinity,
): ReadonlyMap<string, Point> {
  const result = new Map<string, Point>(),
    layout = node.layout;
  if (!layout || layout.mode === "overlay") return result;
  const sizes = children.map((child) => box(child.id));
  const width = Math.max(0, ...sizes.map((b) => b.width)),
    height = Math.max(0, ...sizes.map((b) => b.height));
  let x = 0,
    y = 0;
  let rowHeight = 0;
  children.forEach((child, i) => {
    const b = sizes[i] as Bounds;
    if (layout.mode === "row" && x > 0 && x + b.width > available) {
      x = 0;
      y += rowHeight + layout.gap;
      rowHeight = 0;
    }
    if (layout.mode === "grid") {
      x = (i % layout.columns) * (width + layout.gap);
      y = Math.floor(i / layout.columns) * (height + layout.gap);
    }
    result.set(child.id, { x: x - b.x, y: y - b.y });
    if (layout.mode === "row") x += b.width + layout.gap;
    rowHeight = Math.max(rowHeight, b.height);
    if (layout.mode === "column") y += b.height + layout.gap;
  });
  return result;
}
