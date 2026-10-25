import type { StageNode } from "../schema.js";
import type { Bounds, CompiledStage, StageContext, ResolvedNode } from "../types.js";
import { resolveStage } from "../resolve/index.js";
import { resolveGraphicBounds } from "../resolve/graphic.js";
import { bounds, corners } from "./affine.js";
import { referenceNode } from "../part-refs.js";

/** Measure explicit identities at the current appearance, including transformed graphic parts. */
export function framingBounds(
  stage: CompiledStage,
  context: StageContext,
  objects: readonly string[],
): Bounds | undefined {
  const nodes = new Map(resolveStage(stage, context).map((n) => [n.source.id, n]));
  const boxes: Bounds[] = [];
  for (const ref of objects) {
    const source = referenceNode(ref, stage.byId),
      node = nodes.get(source.id);
    if (!painted(node)) continue;
    const part = ref.split(".")[1];
    if (part && !partVisible(source, part, context)) continue;
    if (!part && source.kind === "group") {
      boxes.push(
        ...[...nodes.values()]
          .filter(
            (n) =>
              n.source.kind !== "group" && descendant(stage, n.source.id, source.id) && visible(n),
          )
          .map((n) => n.bounds),
      );
      continue;
    }
    const box = part
      ? resolveGraphicBounds(source, node.props, context, { part, matrix: node.transform })
      : node.bounds;
    if (box) boxes.push(box);
  }
  return boxes.length ? bounds(boxes.flatMap(corners)) : undefined;
}

function descendant(stage: CompiledStage, id: string, root: string): boolean {
  let current = stage.byId.get(id);
  while (current) {
    if (current.id === root) return true;
    current = stage.byId.get(current.parent ?? current.coordinates ?? "");
  }
  return false;
}

function partVisible(node: StageNode, part: string, context: StageContext): boolean {
  const graphic =
    node.kind === "svg" ? context.prepared?.graphics?.[node.id] : context.prepared?.math[node.id];
  return [...(graphic?.partAncestors?.[part] ?? []), part].every((id) => {
    const pose = context.pose?.[`${node.id}.${id}`];
    return Number(pose?.["visible"] ?? 1) > 0 && Number(pose?.["opacity"] ?? 1) > 0;
  });
}

function visible(node: ResolvedNode): boolean {
  return Number(node.props["visible"]) > 0 && Number(node.props["opacity"]) > 0;
}

function painted(node: ResolvedNode | undefined): node is ResolvedNode {
  return node !== undefined && visible(node);
}
