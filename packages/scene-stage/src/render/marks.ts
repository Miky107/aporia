import { svgMark } from "./svg.js";
import { h, type VNode } from "@aporia/scene-runtime/vdom";
import type { ResolvedNode, StageContext } from "../types.js";
import { pathLength, pathString } from "../geometry/paths.js";
import { axes } from "./axes.js";
import { mathParts } from "./math-parts.js";
import { resourceId } from "./ids.js";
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
  if (node.paths.length)
    return [
      h("path", {
        d: pathString(node.paths),
        ...pathStyle(node),
        ...(headVisible(node) ? { "marker-end": `url(#${resourceId(context, "arrow")})` } : {}),
      }),
    ];
  if (n.kind === "line" || n.kind === "arrow")
    return [h("path", { d: `M0,0L${String(p["width"])},${String(p["height"])}`, fill: "none" })];
  return n.kind === "rect"
    ? [h("rect", { x: 0, y: 0, width: Number(p["width"]), height: Number(p["height"]) })]
    : [];
}
function headVisible(node: ResolvedNode): boolean {
  return (
    ["arrow", "vectorField"].includes(node.source.kind) &&
    Number(node.props["draw"]) >= 1 &&
    Number(node.props["trimEnd"]) >= 1
  );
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
function pathStyle(node: ResolvedNode): Record<string, string | number> {
  const length = Math.max(1e-6, pathLength(node.paths)),
    draw = Math.max(0, Math.min(1, Number(node.props["draw"])));
  const start = Math.max(0, Math.min(1, Number(node.props["trimStart"]))),
    end = Math.max(start, Math.min(1, Number(node.props["trimEnd"])));
  return {
    "stroke-dasharray":
      start > 0 || end < 1
        ? `${String(length * (end - start))} ${String(length * 2)}`
        : `${String(length)} ${String(length)}`,
    "stroke-dashoffset": start > 0 || end < 1 ? -length * start : length * (1 - draw),
    "fill-opacity": draw < 1 ? 0 : Math.max(0, Math.min(1, Number(node.props["fillProgress"]))),
  };
}
