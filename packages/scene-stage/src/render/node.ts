import { h, type VNode } from "@aporia/scene-runtime/vdom";
import type { ResolvedNode, StageContext } from "../types.js";
import { roleInk } from "./ink.js";
import { visualAlpha, unitAlpha } from "./alpha.js";
import { marks } from "./marks.js";

export function nodeInk(node: ResolvedNode, context: StageContext): string {
  return roleInk(String(node.props["role"] ?? "ink"), context.theme);
}

export function paintNode(node: ResolvedNode, context: StageContext): VNode {
  const n = node.source,
    p = node.props,
    visible = nodeVisible(node);
  const color = nodeInk(node, context);
  const selected = context.selection?.includes(n.id) ?? false;
  const opacity = nodeOpacity(node);
  return h(
    "g",
    {
      "data-key": n.id,
      "data-stage-node": n.id,
      transform: `matrix(${node.transform.join(" ")})`,
      color,
      fill: n.fill ? color : "none",
      stroke: color,
      "stroke-width": Number(p["strokeWidth"]),
      "vector-effect": "non-scaling-stroke",
      opacity,
      display: visible ? "inline" : "none",
      "aria-hidden": visible ? "false" : "true",
      ...semantics(node, visible, selected),
      ...(selected ? { "data-selected": "true" } : {}),
    },
    marks(node, context),
  );
}
export function isVisible(p: ResolvedNode["props"]): boolean {
  return (
    Number(p["visible"]) > 0 &&
    Number(p["opacity"]) > 0 &&
    Number(p["draw"]) > 0 &&
    Number(p["trimEnd"]) > Number(p["trimStart"])
  );
}
function semantics(
  node: ResolvedNode,
  visible: boolean,
  selected: boolean,
): Record<string, string | number> {
  const n = node.source;
  if (!visible || (!n.selectable && !n.drag)) return { "pointer-events": "none" };
  return {
    tabindex: 0,
    role: "button",
    "aria-label": n.label ?? n.id,
    "aria-pressed": String(selected),
    style: "cursor:pointer",
    "pointer-events": "bounding-box",
    ...(n.drag ? { "data-stage-params": [n.drag.x, n.drag.y].filter(Boolean).join(" ") } : {}),
  };
}

function projectedVisible(node: ResolvedNode): boolean {
  return (
    !node.source.project || (node.projection !== undefined && (node.projection.opacity ?? 1) > 0)
  );
}
export function nodeVisible(node: ResolvedNode): boolean {
  return isVisible(node.props) && projectedVisible(node);
}
export function nodeOpacity(node: ResolvedNode): number {
  return visualAlpha(node.props) * unitAlpha(node.projection?.opacity ?? 1);
}
