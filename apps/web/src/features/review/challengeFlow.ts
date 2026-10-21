import type { ChallengeOutcome, ChallengePrompt } from "@aporia/core/generated";

import type { MessageKey } from "../../i18n/en";

/** Aporia's reply to one attempt, kept beside the person's words. Never a verdict; a note, a date and maybe a way back. */
export interface ChallengeReply {
  readonly answer: string;
  readonly reply: string;
  readonly mode: ChallengeOutcome["mode"];
  readonly guided: ChallengeOutcome["guided"];
  readonly nextDueAt: string;
}

/**
 * A challenge in focus. After a clarifying reply the phase goes back to answering so the person can try once more on
 * the same challenge; `tries` counts the attempts so the answer box starts empty each time.
 */
export interface ChallengeFlow {
  readonly kind: "challenge";
  readonly challenge: ChallengePrompt;
  readonly phase: "answering" | "sending" | "replied";
  readonly replied: ChallengeReply | null;
  readonly tries: number;
  readonly error: MessageKey | null;
}

export type ChallengeFlowEvent =
  | { readonly type: "CHALLENGE_LOADED"; readonly challenge: ChallengePrompt }
  | {
      readonly type: "CHALLENGE_REPLIED";
      readonly answer: string;
      readonly outcome: ChallengeOutcome;
    };

/** A freshly loaded challenge: nothing tried yet. */
export function startChallenge(challenge: ChallengePrompt): ChallengeFlow {
  return { kind: "challenge", challenge, phase: "answering", replied: null, tries: 0, error: null };
}

/** A clarifying reply keeps the answer box open on the same challenge; any other reply lets the person continue. */
export function onChallengeReplied(
  flow: ChallengeFlow,
  answer: string,
  outcome: ChallengeOutcome,
): ChallengeFlow {
  const { reply, mode, guided, nextDueAt } = outcome;
  return {
    ...flow,
    phase: mode === "clarify" ? "answering" : "replied",
    replied: { answer, reply, mode, guided, nextDueAt },
    tries: flow.tries + 1,
    error: null,
  };
}
