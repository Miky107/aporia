import { h, type VNode } from "@aporia/scene-runtime/vdom";
import type { ResolvedNode, StageContext } from "../types.js";
import { partOverlays } from "./part-overlays.js";
import { nodeVisible, nodeOpacity } from "./node.js";

export function overlay(node: ResolvedNode, context: StageContext): VNode[] {
  if (!nodeVisible(node)) return [];
  const selected = context.selection?.includes(node.source.id) ?? false;
  const emphasis = emphasisOf(node, context);
  const parts = partOverlays(node, context);
  if (!selected && emphasis <= 0) return parts;
  const b = node.bounds,
    padding = 4;
  return [
    ...parts,
    h("rect", {
      x: b.x - padding,
      y: b.y - padding,
      width: b.width + 2 * padding,
      height: b.height + 2 * padding,
      fill: "none",
      stroke: context.theme.accent,
      "stroke-width": 1.5,
      "vector-effect": "non-scaling-stroke",
      opacity: (selected ? 0.8 : emphasis) * nodeOpacity(node),
      "pointer-events": "none",
      "aria-hidden": "true",
    }),
  ];
}

function emphasisOf(node: ResolvedNode, context: StageContext): number {
  return context.highlight?.includes(node.source.id) ? 0.8 : Number(node.props["emphasis"] ?? 0);
}
