import { parameterProperties } from "./parameter-properties.js";
import { spatialBaseline } from "../spatial/baseline.js";
import type { CompiledStage, StageContext } from "../types.js";
import type { StageNode } from "../schema.js";
export interface PieceInput {
  readonly param: string;
  readonly axis: number;
  readonly position: readonly number[];
}
interface Handoff {
  readonly id: string;
  readonly properties: readonly string[];
  readonly piece?: PieceInput;
}
/** Exact inputs and external quantity controls yield the same actors as direct gestures. */
export function parameterHandoffs(
  stage: CompiledStage,
  context: StageContext,
  params: StageContext["params"],
  names: readonly string[] = Object.keys(params),
): Handoff[] {
  const changed = new Set(names);
  if (!changed.size) return [];
  const result: Handoff[] = [];
  let baseline: ReturnType<typeof spatialBaseline> | undefined;
  const getBaseline = () => (baseline ??= spatialBaseline(stage, context));
  for (const node of stage.order) {
    const properties = parameterProperties(node, changed);
    if (properties.length) result.push({ id: node.id, properties });
    result.push(...pieceHandoffs(node, changed, context, getBaseline));
  }
  return result;
}
function pieceHandoffs(
  node: StageNode,
  changed: ReadonlySet<string>,
  context: StageContext,
  baseline: () => ReturnType<typeof spatialBaseline>,
): Handoff[] {
  const result: Handoff[] = [];
  for (const binding of node.manipulate ?? []) {
    if (!changed.has(binding.param)) continue;
    const id = `${node.id}.${binding.object}`,
      position = context.pose?.[id]?.["position"] ?? baseline()[id]?.["position"];
    if (!Array.isArray(position)) continue;
    const axis = { x: 0, y: 1, z: 2 }[binding.axis];
    result.push({
      id,
      properties: [],
      piece: {
        param: binding.param,
        axis,
        position: position as number[],
      },
    });
  }
  return result;
}
