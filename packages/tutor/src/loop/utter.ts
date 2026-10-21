import type { Decision } from "../engine/decide.js";
import { expectedAnswerOf } from "../engine/probe.js";
import type { SceneOutcome } from "../scene/types.js";
import { figureOf, type Frame } from "./frame.js";
import { speak, type SayRequest, type SayResult } from "./say.js";
import { Speaker, type SpeakerOptions } from "./speaker.js";
import type { TurnRun } from "./turn-run.js";

type Anyone = Pick<Decision, "facts"> & {
  readonly constraints?: { readonly truthHidden: boolean };
};

/** `awaiting_prediction` is the only state in which the answer-leak guard looks for the truth. */
function speechOf(run: TurnRun, frame: Frame, decision: Anyone): Omit<SpeakerOptions, "scene"> {
  const hidden = decision.facts.pending && (decision.constraints?.truthHidden ?? false);
  const state = hidden ? "awaiting_prediction" : decision.facts.pending ? "predicted" : "closed";
  return {
    lang: run.input.utterance.lang,
    anchor: figureOf(frame.anchor),
    momentState: state,
    expected: hidden ? expectedAnswerOf(decision.facts.truth) : undefined,
  };
}

export function sayRequest(
  run: TurnRun,
  frame: Frame,
  decision: Anyone,
  speech: { readonly text: string; readonly scene?: Promise<SceneOutcome> | undefined },
): SayRequest {
  return { ...speechOf(run, frame, decision), text: speech.text, scene: speech.scene };
}

/** A speaker for a streamed reply; `scene` is read when a `[[fig]]` marker needs it, not when the speaker is made. */
export const speakerFor = (
  run: TurnRun,
  frame: Frame,
  decision: Anyone,
  extra: Pick<SpeakerOptions, "scene" | "maxSentences" | "grounding"> = {},
): Speaker => new Speaker(run, { ...speechOf(run, frame, decision), ...extra });

export const utter = (run: TurnRun, request: SayRequest): Promise<SayResult> => speak(run, request);
