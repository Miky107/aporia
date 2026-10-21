import type { StoreApi } from "zustand/vanilla";

import { UI_LOCALE } from "../../i18n/t";
import type { TurnApi } from "./api";
import type { ConversationState } from "./conversation/conversationStore";
import type { UtteranceRequest } from "./contracts";

export interface ControlChange {
  readonly momentId: string;
  readonly param: string;
  readonly value: number;
}

export interface EvidenceDeps {
  readonly api: Pick<TurnApi, "postTurn">;
  readonly conversation: StoreApi<ConversationState>;
  /** The language the learner writes in; the interface language when unknown. */
  readonly lang?: string;
}

/** Evidence of a learner gesture: the utterance shape of contracts/schemas/utterance.schema.yaml. */
export function buildControlEvidence(
  change: ControlChange,
  clientSeq: number,
  lang: string = UI_LOCALE,
): UtteranceRequest {
  return {
    clientSeq,
    modality: "gesture",
    lang,
    fromMomentId: change.momentId,
    gesture: { kind: "control_change", param: change.param, value: change.value },
  };
}

/**
 * Sends one control change through the turns path. Without a session there is nobody to tell
 * (offline-first panel, ADR-028), so it is a no-op; it never rejects.
 */
export async function submitControlChange(
  change: ControlChange,
  deps: EvidenceDeps,
): Promise<void> {
  const { sessionId, takeClientSeq } = deps.conversation.getState();
  if (sessionId === null) {
    return;
  }
  try {
    await deps.api.postTurn(sessionId, buildControlEvidence(change, takeClientSeq(), deps.lang));
  } catch {
    // Evidence is best effort; the next committed change supersedes it.
  }
}
