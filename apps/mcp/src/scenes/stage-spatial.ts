import { Space3dPropsSchema } from "@aporia/core/generated";
import type { CompiledStage, StageContext } from "@aporia/scene-stage";
import { baseStageFrame } from "@aporia/scene-stage";
/** Validate actual sampled geometry on the server before an unrenderable state can be saved. */
export async function validateStageSpatial(
  stage: CompiledStage,
  context: StageContext,
): Promise<void> {
  const spaces = stage.order.filter((n) => n.kind === "space3d");
  if (!spaces.length) return;
  const { checkSpace3dLimits, SPACE3D_LIMITS } = await import("@aporia/scene-3d/kernel");
  const clock = stage.spec.clock;
  const time = clock
    ? (context.pose?.[clock]?.["value"] ?? baseStageFrame(stage, context)[clock]?.["value"])
    : 0;
  if (typeof time !== "number") throw new Error("stage clock requires a scalar tracker");
  let total = 0;
  for (const space of spaces) {
    total += checkSpace3dLimits(Space3dPropsSchema.parse(space.scene), {
      ...context.params,
      stageTime: time,
    });
    if (total > SPACE3D_LIMITS.vertices)
      throw new Error("stage exceeds aggregate spatial geometry budget");
  }
}
