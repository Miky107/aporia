import { h, type VNode, type VChild } from "@aporia/scene-runtime/vdom";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
import { poseMatrix } from "../geometry/affine.js";
import { inverse, multiply } from "../geometry/affine.js";
import { svgMatrix } from "../geometry/svg-matrix.js";
import type { MathGraphic, Matrix2 } from "../types.js";
import { partTransform } from "../math/part-transform.js";

import {
  graphicEffect,
  graphicAttributes,
  REST_EFFECT,
  type GraphicEffect,
} from "./graphic-effects.js";
export interface MathPartGeometry {
  readonly graphic: MathGraphic;
  readonly size: number;
  readonly drawing?: Readonly<Record<string, unknown>>;
  readonly ink?: (role: string) => string;
}
interface PartRender {
  readonly id: string;
  readonly pose: MotionFrame;
  readonly geometry?: MathPartGeometry;
  readonly effect: GraphicEffect;
}
/** Structural sharing retains untouched glyph subtrees between samples. */
export function mathParts(
  tree: VNode,
  id: string,
  pose: MotionFrame = {},
  geometry?: MathPartGeometry,
): VNode {
  return renderPart(tree, {
    id,
    pose,
    ...(geometry ? { geometry } : {}),
    effect: graphicEffect(REST_EFFECT, geometry?.drawing),
  });
}
function renderPart(tree: VNode, options: PartRender): VNode {
  const part = tree.attrs["data-math-part"],
    props = typeof part === "string" ? options.pose[`${options.id}.${part}`] : undefined,
    color =
      props?.["role"] === undefined ? undefined : options.geometry?.ink?.(String(props["role"])),
    effect = graphicEffect(
      definition(tree) ? REST_EFFECT : options.effect,
      props,
      color,
      tree.attrs,
    );
  const children = tree.children.map((child): VChild =>
    typeof child === "object" ? renderPart(child, { ...options, effect }) : child,
  );
  const base = props ? partAttributes(tree, String(part), props, options.geometry) : tree.attrs;
  const attrs = graphicAttributes({ ...tree, attrs: base }, effect);
  if (attrs === tree.attrs && children.every((child, i) => child === tree.children[i])) return tree;
  return h(tree.tag, attrs, children);
}
function definition(tree: VNode): boolean {
  return ["defs", "clipPath", "mask", "symbol", "linearGradient", "radialGradient"].includes(
    tree.tag,
  );
}
function partAttributes(
  tree: VNode,
  part: string,
  props: Readonly<Record<string, unknown>>,
  geometry?: MathPartGeometry,
) {
  return {
    ...tree.attrs,
    transform: `matrix(${multiply(svgMatrix(String(tree.attrs["transform"] ?? "")), partMatrix(part, props, geometry)).join(" ")})`,
    opacity:
      Number(tree.attrs["opacity"] ?? 1) * Math.max(0, Math.min(1, Number(props["opacity"] ?? 1))),
    ...visibility(props),
  };
}
function visibility(props: Readonly<Record<string, unknown>>): Record<string, string> {
  return Number(props["visible"] ?? 1) <= 0 || Number(props["opacity"] ?? 1) <= 0
    ? { display: "none", "aria-hidden": "true" }
    : {};
}
function partMatrix(
  part: string,
  props: Readonly<Record<string, unknown>>,
  geometry: MathPartGeometry | undefined,
): Matrix2 {
  if (!geometry) return poseMatrix(props);
  const local = partTransform(part, props, geometry.graphic, geometry.size);
  const space = geometry.graphic.partSpaces[part];
  if (!space) return local;
  const scaled = multiply([geometry.size, 0, 0, geometry.size, 0, 0], space),
    inv = inverse(scaled);
  return inv ? multiply(inv, multiply(local, scaled)) : local;
}
