import { h, type VNode } from "@aporia/scene-runtime/vdom";
import type { ResolvedNode, StageContext } from "../types.js";
import { marks } from "./marks.js";

export function nodeInk(node: ResolvedNode, context: StageContext): string {
  const role = String(node.props["role"] ?? "ink");
  const known: Readonly<Record<string, string>> = {
    ink: context.theme.ink,
    muted: context.theme.muted,
    accent: context.theme.accent,
    tension: context.theme.tension,
    background: context.theme.background,
    ...context.theme.roles,
  };
  return /^#[a-f\d]{6}([a-f\d]{2})?$/i.test(role) ? role : (known[role] ?? context.theme.ink);
}
export function paintNode(node: ResolvedNode, context: StageContext): VNode {
  const n = node.source,
    p = node.props,
    visible = Number(p["visible"]) > 0 && Number(p["opacity"]) > 0 && projected(node, context);
  const color = nodeInk(node, context);
  const selected = context.selection?.includes(n.id) ?? false;
  const opacity = Math.max(0, Math.min(1, Number(p["opacity"]))) * projectedOpacity(node, context);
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
  };
}

function projected(node: ResolvedNode, context: StageContext): boolean {
  const p = node.source.project;
  return (
    !p ||
    context.project?.(
      p.space,
      p.object,
      p.point?.map((v) => (typeof v === "number" ? v : 0)) ?? [0, 0, 0],
    ) !== undefined
  );
}

function projectedOpacity(node: ResolvedNode, context: StageContext): number {
  const p = node.source.project;
  return p ? (context.project?.(p.space, p.object, [0, 0, 0])?.opacity ?? 1) : 1;
}
