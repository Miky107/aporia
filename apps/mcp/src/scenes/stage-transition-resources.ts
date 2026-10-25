import {
  baseStageFrame,
  renderStage,
  samplePresentation,
  type CompiledStage,
  type StageContext,
} from "@aporia/scene-stage";
import { presentationOf } from "@aporia/scene-runtime";
import { stagePresentation } from "../shared/stage-presentation.js";
import { validateStageSpatial } from "./stage-spatial.js";
/** Catch unsupported construction and invalid intermediate geometry before publishing a figure. */
export async function validatePreparedTransitions(
  spec: unknown,
  stage: { id: string; composition: CompiledStage },
  context: StageContext,
): Promise<void> {
  const presentation = stagePresentation(spec, stage.id);
  if (!presentation) return;
  for (const transition of presentation.transitions ?? []) {
    const current = {
        ...context,
        params: { ...context.params, ...presentationOf(spec)?.states[transition.to]?.params },
      },
      base = baseStageFrame(stage.composition, current);
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      const pose = samplePresentation(presentation, base, { ...transition, progress }),
        sample = { ...current, pose };
      renderStage(stage.composition, sample);
      await validateStageSpatial(stage.composition, sample);
    }
  }
}
