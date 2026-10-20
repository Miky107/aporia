import type { ExpectedAnswer, MomentState } from "@aporia/guardrails";
import type { SceneOutcome } from "../scene/types.js";
import type { FigureRef } from "../text/fig-markers.js";
import { Speaker, type SayResult } from "./speaker.js";
import type { TurnRun } from "./turn-run.js";

export type { SayResult } from "./speaker.js";

export interface SayRequest {
  readonly text: string;
  readonly lang: string;
  /** Resolves when the scene branch settled; awaited (bounded) only when the text carries a `[[fig]]` marker. */
  readonly scene?: Promise<SceneOutcome> | undefined;
  readonly anchor?: FigureRef | undefined;
  readonly momentState: MomentState;
  readonly expected?: ExpectedAnswer | undefined;
}

/** A reply that is already whole (a clarification, a final value nobody streamed): same gate and guards, sentence by sentence. */
export async function speak(run: TurnRun, request: SayRequest): Promise<SayResult> {
  const { text, scene, ...rest } = request;
  const speaker = new Speaker(run, { ...rest, scene: () => scene });
  await speaker.text(text);
  return speaker.finish();
}
