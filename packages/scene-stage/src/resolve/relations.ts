import type { Bounds, Matrix2 } from "../types.js";
import type { StageNode } from "../schema.js";
import { inverse, transform, corners } from "../geometry/affine.js";
import type { Subpath } from "../geometry/paths.js";
/** Annotation geometry follows measured world bounds without moving the object. */
export function relation(node: StageNode, box: Bounds, matrix: Matrix2): Subpath[] {
  const inv = inverse(matrix);
  if (!inv) return [];
  const b = { x: box.x - 5, y: box.y - 5, width: box.width + 10, height: box.height + 10 };
  const points =
    node.kind === "outline"
      ? corners(b)
      : node.kind === "underline"
        ? [
            { x: b.x, y: b.y + b.height },
            { x: b.x + b.width, y: b.y + b.height },
          ]
        : brace(b);
  return [{ closed: node.kind === "outline", points: points.map((p) => transform(inv, p)) }];
}
function brace(b: Bounds): { x: number; y: number }[] {
  const y = b.y + b.height,
    x = b.x,
    w = b.width;
  return [
    { x, y },
    { x: x + w * 0.05, y: y + 7 },
    { x: x + w * 0.45, y: y + 7 },
    { x: x + w * 0.5, y: y + 12 },
    { x: x + w * 0.55, y: y + 7 },
    { x: x + w * 0.95, y: y + 7 },
    { x: x + w, y },
  ];
}
