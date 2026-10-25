import { immutable } from "@aporia/scene-runtime/motion";
import type { CompiledStage, StageContext } from "../types.js";
import type { StageNode } from "../schema.js";
import type { NodePose } from "./properties.js";
import { localPaths } from "./local.js";
import type { Subpath } from "../geometry/paths.js";
import { deform } from "../geometry/deform.js";

interface Cached {
  readonly params: string;
  readonly geometry: readonly unknown[];
  readonly paths: readonly Subpath[];
}
const stages = new WeakMap<CompiledStage, Map<string, Cached>>();
/** Geometry is rebuilt for changed inputs, not for an opacity or camera frame. */
export function cachedPaths(
  stage: CompiledStage,
  node: StageNode,
  p: NodePose,
  context: StageContext,
): readonly Subpath[] {
  let nodes = stages.get(stage);
  if (!nodes) {
    nodes = new Map();
    stages.set(stage, nodes);
  }
  const params = JSON.stringify(context.params),
    old = nodes.get(node.id);
  const geometry = [
    p["points"],
    p["paths"],
    p["radius"],
    p["width"],
    p["height"],
    node.map || node.deformation || node.kind === "trace" ? context.time : undefined,
  ];
  if (old && old.params === params && geometry.every((v, i) => v === old.geometry[i]))
    return old.paths;
  const paths = immutable(deform(stage, node, localPaths(stage, node, p, context), context));
  nodes.set(node.id, { params, geometry, paths });
  return paths;
}
