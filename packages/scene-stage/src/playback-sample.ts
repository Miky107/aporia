import type { MotionFrame } from "@aporia/scene-runtime/motion";
import { StagePlayer, type StagePresentation } from "./playback.js";
export interface PresentationSample {
  readonly from: string;
  readonly to: string;
  readonly progress: number;
}
/** Preview and validation use the same reconstruction and choreography as the live player. */
export function samplePresentation(
  presentation: StagePresentation,
  base: MotionFrame,
  sample?: PresentationSample,
): MotionFrame {
  const player = new StagePlayer(
    { ...presentation, initial: sample?.from ?? presentation.initial },
    { now: () => 0, request: () => 0, cancel: () => {} },
    { base: () => base, apply: () => {} },
  );
  try {
    if (sample) {
      player.go(sample.to, true);
      player.seek(sample.progress);
    }
    return player.snapshot();
  } finally {
    player.dispose();
  }
}
