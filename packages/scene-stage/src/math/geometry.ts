import type { VNode } from "@aporia/scene-runtime/vdom";
import type { Bounds, Matrix2 } from "../types.js";
import { bounds, corners, multiply, transform } from "../geometry/affine.js";
import { svgMatrix } from "../geometry/svg-matrix.js";
import { pathBounds } from "../geometry/path-bounds.js";

export interface MathGeometry {
  readonly partBounds: Readonly<Record<string, Bounds>>;
  readonly partSpaces: Readonly<Record<string, Matrix2>>;
}
export function mathGeometry(tree: VNode, unit = 0.001): MathGeometry {
  const view = String(tree.attrs["viewBox"]).split(/\s+/).map(Number);
  const root: Matrix2 = [unit, 0, 0, unit, -(view[0] ?? 0) * unit, -(view[1] ?? 0) * unit];
  const partBounds: Record<string, Bounds> = {},
    partSpaces: Record<string, Matrix2> = {};
  const visit = (node: VNode, parent: Matrix2): Bounds | undefined => {
    const m = multiply(parent, svgMatrix(String(node.attrs["transform"] ?? "")));
    const own =
      node.tag === "path" ? [pathBounds(String(node.attrs["d"] ?? ""), m)] : rectangle(node, m);
    const boxes = [
      ...own,
      ...node.children
        .filter((c): c is VNode => typeof c === "object")
        .map((c) => visit(c, m))
        .filter((b): b is Bounds => b !== undefined),
    ];
    if (!boxes.length) return undefined;
    const b = bounds(boxes.flatMap(corners));
    const part = node.attrs["data-math-part"];
    if (typeof part === "string") {
      partBounds[part] = b;
      partSpaces[part] = m;
    }
    return b;
  };
  visit(tree, root);
  return { partBounds, partSpaces };
}
function rectangle(node: VNode, m: Matrix2): Bounds[] {
  if (node.tag !== "rect") return [];
  const a = node.attrs,
    b = {
      x: Number(a["x"] ?? 0),
      y: Number(a["y"] ?? 0),
      width: Number(a["width"] ?? 0),
      height: Number(a["height"] ?? 0),
    };
  return [bounds(corners(b).map((p) => transform(m, p)))];
}
