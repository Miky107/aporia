import { spatialBaseline } from "./spatial/baseline.js";
import { partBaselines } from "./frame-parts.js";
import type { CompiledStage, StageContext } from "./types.js";
import { resolveStage } from "./resolve/index.js";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
/** Absolute baselines include cameras, without persisting intermediate frames. */
export function baseStageFrame(stage: CompiledStage, context: StageContext): MotionFrame {
  const result: Record<string, MotionFrame[string]> = Object.fromEntries(
    resolveStage(stage, { ...context, pose: {} }).map((n) => [n.source.id, n.props]),
  );
  const views = stage.spec.viewports ?? [
    { id: "main", center: [context.width / 2, context.height / 2], scale: 1 },
  ];
  for (const view of views) {
    const camera = context.cameras?.[view.id];
    result[`_camera.${view.id}`] = {
      value: camera?.center ?? view.center,
      scaleX: camera?.scale ?? view.scale,
    };
  }
  return { ...result, ...partBaselines(stage), ...spatialBaseline(stage, context) };
}
