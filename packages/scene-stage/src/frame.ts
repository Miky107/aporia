import { stageViewports } from "./geometry/viewports.js";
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
  for (const view of stageViewports(stage, { ...context, pose: {} })) {
    if (view.mode !== "2d") continue;
    const m = view.matrix;
    result[`_camera.${view.id}`] = {
      value: [
        (view.box.x + view.box.width / 2 - m[4]) / m[0],
        (view.box.y + view.box.height / 2 - m[5]) / m[3],
      ],
      scaleX: m[0],
    };
  }
  return { ...result, ...partBaselines(stage), ...spatialBaseline(stage, context) };
}
