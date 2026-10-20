import type { Interpretation } from "@aporia/core/generated";
import type { SessionEventDraft } from "../domain/types.js";
import type { Facts } from "../engine/decide.js";
import type { EngineMove, EpistemicType } from "../domain/types.js";
import type { SceneOutcome } from "../scene/types.js";
import type { FallbackReason } from "../stream/map-event.js";
import type { SafetyCategory } from "../safety/port.js";

/** How the stages ended; `settle` turns it (plus the abort cause) into the closing events. */
export type Finish =
  | {
      /** A safety verdict closed the turn before any model call: fixed text, no scene, no planner. */
      readonly kind: "safety";
      readonly category: SafetyCategory;
      readonly move: "close" | "answer_briefly";
      readonly text: string;
      readonly interpretation: Interpretation;
      readonly facts?: Facts | undefined;
    }
  | {
      readonly kind: "done";
      readonly move: EngineMove;
      readonly text: string;
      readonly scene: SceneOutcome | undefined;
      readonly interpretation: Interpretation;
      readonly facts: Facts;
      readonly epistemicType?: EpistemicType | undefined;
      /** Events emitted after the scene outcome, such as the tour patch of `explain.mechanism`; they do not degrade the turn. */
      readonly notes?: readonly SessionEventDraft[] | undefined;
    }
  | {
      readonly kind: "fallback";
      readonly reason: FallbackReason | "aborted";
      readonly interpretation?: Interpretation | undefined;
      readonly facts?: Facts | undefined;
    };

export const fallback = (reason: FallbackReason | "aborted" | "limit", interpretation?: Interpretation, facts?: Facts): Finish => ({
  kind: "fallback",
  reason: reason === "limit" ? "budget" : reason,
  interpretation,
  facts,
});
