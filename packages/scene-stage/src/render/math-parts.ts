import { h, type VNode, type VChild } from "@aporia/scene-runtime/vdom";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
import { poseMatrix } from "../geometry/affine.js";
import { inverse, multiply } from "../geometry/affine.js";
import { svgMatrix } from "../geometry/svg-matrix.js";
import type { MathGraphic, Matrix2 } from "../types.js";
import { partTransform } from "../math/part-transform.js";

/** Structural sharing retains untouched glyph subtrees between samples. */
export function mathParts(
  tree: VNode,
  id: string,
  pose: MotionFrame = {},
  geometry?: { graphic: MathGraphic; size: number },
): VNode {
  const part = tree.attrs["data-math-part"];
  const props = typeof part === "string" ? pose[`${id}.${part}`] : undefined;
  const children = tree.children.map((child): VChild =>
    typeof child === "object" ? mathParts(child, id, pose, geometry) : child,
  );
  if (!props && children.every((child, i) => child === tree.children[i])) return tree;
  const attrs = props
    ? {
        ...tree.attrs,
        transform: `matrix(${multiply(svgMatrix(String(tree.attrs["transform"] ?? "")), partMatrix(String(part), props, geometry)).join(" ")})`,
        opacity:
          Number(tree.attrs["opacity"] ?? 1) *
          Math.max(0, Math.min(1, Number(props["opacity"] ?? 1))),
        ...visibility(props),
      }
    : tree.attrs;
  return h(tree.tag, attrs, children);
}
function visibility(props: Readonly<Record<string, unknown>>): Record<string, string> {
  return Number(props["visible"] ?? 1) <= 0 || Number(props["opacity"] ?? 1) <= 0
    ? { display: "none", "aria-hidden": "true" }
    : {};
}
function partMatrix(
  part: string,
  props: Readonly<Record<string, unknown>>,
  geometry: { graphic: MathGraphic; size: number } | undefined,
): Matrix2 {
  if (!geometry) return poseMatrix(props);
  const local = partTransform(part, props, geometry.graphic, geometry.size);
  const space = geometry.graphic.partSpaces[part];
  if (!space) return local;
  const scaled = multiply([geometry.size, 0, 0, geometry.size, 0, 0], space),
    inv = inverse(scaled);
  return inv ? multiply(inv, multiply(local, scaled)) : local;
}
