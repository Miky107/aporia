import { h, type VNode } from "@aporia/scene-runtime/vdom";
import type { CompiledStage, ResolvedNode, StageContext } from "../types.js";
import { paintNode } from "./node.js";
import { resourceId } from "./ids.js";

export function inside(stage: CompiledStage, child: string, parent: string): boolean {
  let current = stage.byId.get(child);
  while (current) {
    if (current.id === parent) return true;
    current = stage.byId.get(current.parent ?? "");
  }
  return false;
}
export function definitions(
  stage: CompiledStage,
  nodes: readonly ResolvedNode[],
  context: StageContext,
): VNode {
  const result: VNode[] = [
    h(
      "marker",
      {
        id: resourceId(context, "arrow"),
        viewBox: "0 0 10 10",
        refX: 9,
        refY: 5,
        markerWidth: 5,
        markerHeight: 5,
        orient: "auto-start-reverse",
      },
      [h("path", { d: "M0,0 L10,5 L0,10 Z", fill: "context-stroke", stroke: "none" })],
    ),
  ];
  const referenced = new Set(
    stage.order.flatMap((n) => [n.clip, n.mask].filter((id): id is string => id !== undefined)),
  );
  for (const id of referenced) {
    const children = nodes.filter((n) => inside(stage, n.source.id, id));
    result.push(
      h(
        "clipPath",
        { id: resourceId(context, `clip-${id}`), clipPathUnits: "userSpaceOnUse" },
        children.map((n) => paintNode(n, context)),
      ),
    );
    result.push(
      h(
        "mask",
        { id: resourceId(context, `mask-${id}`), maskUnits: "userSpaceOnUse" },
        children.map((n) =>
          paintNode(
            { ...n, source: { ...n.source, fill: true }, props: { ...n.props, role: "#ffffff" } },
            context,
          ),
        ),
      ),
    );
  }
  return h("defs", { "aria-hidden": "true" }, result);
}
