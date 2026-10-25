import { svgMark } from "./svg.js";
import { h, type VNode } from "@aporia/scene-runtime/vdom";
import type { ResolvedNode, StageContext } from "../types.js";
import { contours } from "./contours.js";
import { axes } from "./axes.js";
import { mathParts } from "./math-parts.js";
import { roleInk } from "./ink.js";
type Painter = (node: ResolvedNode, context: StageContext) => VNode[];
const EMPTY: Painter = () => [];
const PAINTERS: Partial<Record<ResolvedNode["source"]["kind"], Painter>> = {
  group: EMPTY,
  tracker: EMPTY,
  space3d: EMPTY,
  axes,
  text: textMark,
  number: textMark,
  math: mathMark,
  matrix: mathMark,
  image,
  svg: svgMark,
  primitive: (node, context) => {
    const drawing = context.prepared?.drawings?.[node.source.id];
    const tree =
      drawing?.render({
        ...context,
        width: Number(node.props["width"]),
        height: Number(node.props["height"]),
      }) ?? context.prepared?.primitives[node.source.id];
    return tree ? [tree] : [];
  },
};
export function marks(node: ResolvedNode, context: StageContext): VNode[] {
  const painter = PAINTERS[node.source.kind];
  return painter ? painter(node, context) : shape(node, context);
}
function textMark(node: ResolvedNode, context: StageContext): VNode[] {
  const p = node.props;
  const text =
    node.source.kind === "number"
      ? new Intl.NumberFormat(context.locale, { maximumFractionDigits: 4 }).format(
          Number(p["value"]),
        )
      : String(p["text"] ?? "");
  return [
    h(
      "text",
      {
        x: 0,
        y: Number(p["fontSize"]),
        "font-size": Number(p["fontSize"]),
        fill: "currentColor",
        stroke: "none",
      },
      [text],
    ),
  ];
}
function mathMark(node: ResolvedNode, context: StageContext): VNode[] {
  const math = context.prepared?.math[node.source.id];
  if (!math) throw new Error("mathematical scene must be prepared before rendering");
  const size = Number(node.props["fontSize"]);
  return [
    {
      ...mathParts(math.tree, node.source.id, context.pose, {
        graphic: math,
        size,
        drawing: node.props,
        ink: (role) => roleInk(role, context.theme),
      }),
      attrs: {
        ...math.tree.attrs,
        width: math.width * size,
        height: math.height * size,
        overflow: "visible",
      },
    },
  ];
}
function shape(node: ResolvedNode, context: StageContext): VNode[] {
  const p = node.props,
    n = node.source;
  if (node.paths.length) return contours(node, context);
  if (n.kind === "line" || n.kind === "arrow")
    return [
      h("path", {
        d: `M0,0L${String(p["width"])},${String(p["height"])}`,
        fill: "none",
        "vector-effect": "non-scaling-stroke",
      }),
    ];
  return n.kind === "rect"
    ? [
        h("rect", {
          x: 0,
          y: 0,
          width: Number(p["width"]),
          height: Number(p["height"]),
          "vector-effect": "non-scaling-stroke",
        }),
      ]
    : [];
}
function image(node: ResolvedNode, context: StageContext): VNode[] {
  const source = context.assets?.[node.source.asset ?? ""];
  if (!source || !/^data:image\/(png|jpeg|svg\+xml);base64,/.test(source))
    throw new Error("missing or unsupported stage image resource");
  return [
    h("image", {
      href: source,
      width: Number(node.props["width"]),
      height: Number(node.props["height"]),
      preserveAspectRatio: "xMidYMid meet",
    }),
  ];
}
