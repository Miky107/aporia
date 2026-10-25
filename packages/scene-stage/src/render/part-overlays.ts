import { h, type VNode } from "@aporia/scene-runtime/vdom";
import type { ResolvedNode, StageContext, Bounds } from "../types.js";
import { nodeParts } from "../part-refs.js";
import { resolveGraphicBounds } from "../resolve/graphic.js";
import { nodeOpacity, nodeVisible } from "./node.js";
export function partOverlays(node: ResolvedNode, context: StageContext): VNode[] {
  if (!nodeVisible(node)) return [];
  return nodeParts(node.source).flatMap((part) => {
    const id = `${node.source.id}.${part}`,
      opacity = emphasis(id, context);
    if (opacity <= 0 || !partVisible(node, part, context)) return [];
    const box = resolveGraphicBounds(node.source, node.props, context, {
      part,
      matrix: node.transform,
    });
    if (!box) return [];
    return [outline(box, opacity * nodeOpacity(node), context.theme.accent)];
  });
}
function emphasis(id: string, context: StageContext): number {
  if (context.selection?.includes(id) || context.highlight?.includes(id)) return 0.8;
  return Number(context.pose?.[id]?.["emphasis"] ?? 0);
}
function partVisible(node: ResolvedNode, part: string, context: StageContext): boolean {
  const graphic =
    context.prepared?.math[node.source.id] ?? context.prepared?.graphics?.[node.source.id];
  return [...(graphic?.partAncestors?.[part] ?? []), part].every((name) => {
    const pose = context.pose?.[`${node.source.id}.${name}`];
    return visiblePart(pose);
  });
}
function visiblePart(pose: Readonly<Record<string, unknown>> = {}): boolean {
  const { visible = 1, opacity = 1, draw = 1, trimStart = 0, trimEnd = 1 } = pose;
  return (
    Number(visible) > 0 &&
    Number(opacity) > 0 &&
    Number(draw) > 0 &&
    Number(trimEnd) > Number(trimStart)
  );
}
function outline(b: Bounds, opacity: number, color: string): VNode {
  return h("rect", {
    x: b.x - 3,
    y: b.y - 3,
    width: b.width + 6,
    height: b.height + 6,
    fill: "none",
    stroke: color,
    "stroke-width": 1.5,
    "vector-effect": "non-scaling-stroke",
    opacity: Math.max(0, Math.min(1, opacity)),
    "pointer-events": "none",
    "aria-hidden": "true",
  });
}
