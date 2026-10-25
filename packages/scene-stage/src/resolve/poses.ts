import { validateSpatialFrame } from "../spatial/pose-contract.js";
import { unitAlpha } from "../render/alpha.js";
import type { CompiledStage, StageContext } from "../types.js";
import { properties, type NodePose } from "./properties.js";
import { bindProperties } from "./bindings.js";
import { validateConstruction } from "./construction.js";
/** Resolve shared visual inheritance without generating geometry. */
export function resolvePoses(stage: CompiledStage, context: StageContext): Map<string, NodePose> {
  validateSpatialFrame(stage, context.pose);
  const props = new Map(stage.order.map((n) => [n.id, properties(stage, n, context)]));
  bindProperties(stage, props, context);
  for (const node of stage.order) {
    const parent = props.get(node.parent ?? node.coordinates ?? ""),
      p = props.get(node.id);
    if (parent && p)
      props.set(node.id, {
        ...p,
        opacity: unitAlpha(p["opacity"]) * unitAlpha(parent["opacity"]),
        visible: unitAlpha(p["visible"]) * unitAlpha(parent["visible"]),
        draw: Number(p["draw"]) * Number(parent["draw"]),
        fillProgress: Number(p["fillProgress"]) * Number(parent["fillProgress"]),
        trimStart: Math.max(Number(p["trimStart"]), Number(parent["trimStart"])),
        trimEnd: Math.min(Number(p["trimEnd"]), Number(parent["trimEnd"])),
      });
  }
  for (const node of stage.order) validateConstruction(node, props.get(node.id) ?? {});
  return props;
}
export function clockContext(
  stage: CompiledStage,
  context: StageContext,
  poses: ReadonlyMap<string, NodePose>,
): StageContext {
  if (!stage.spec.clock) return context;
  const time = Number(poses.get(stage.spec.clock)?.["value"]);
  if (!Number.isFinite(time)) throw new Error("stage clock must be a finite numeric tracker");
  return { ...context, time };
}
