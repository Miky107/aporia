import type { CompiledStage, Point, StageContext } from "../types.js";
import type { StageNode } from "../schema.js";
/** Resolve authored coordinates once for geometry, visibility and accessibility alike. */
export function projectedPoint(
  stage: CompiledStage,
  node: StageNode,
  context: StageContext,
): Point | undefined {
  const project = node.project;
  if (!project) return undefined;
  const point = project.point?.map((v) =>
    typeof v === "number" ? v : stage.evaluate(v, context.params),
  ) ?? [0, 0, 0];
  return context.project?.(project.space, project.object, point, project.anchor);
}
