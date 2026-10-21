import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { Dispatch } from "react";

import type { MessageKey } from "../../i18n/en";
import { ApiError } from "../session/api/http";
import { answerReview, attemptChallenge, getReviewSummary, getUpNext } from "./api/review";
import type { AttemptInput } from "./api/review";
import { INITIAL_FLOW, reviewFlow } from "./reviewFlow";
import type { ReviewFlow, ReviewFlowEvent } from "./reviewFlow";

export interface ReviewFlowControls {
  readonly flow: ReviewFlow;
  /** When nothing is due: the time the next prompt returns, or null when none is scheduled. */
  readonly nextDueAt: string | null;
  readonly load: () => void;
  /** Sends the person's words; `input` says whether they were dictated (challenges record it). */
  readonly send: (answer: string, input?: AttemptInput) => void;
  readonly again: () => void;
}

/** Answer failures as calm sentences; the typed answer is kept so nothing is lost. */
export function sendErrorKey(error: unknown): MessageKey {
  if (!(error instanceof ApiError)) {
    return "review.error.send";
  }
  if (error.status === 409) {
    return "review.error.notReady";
  }
  if (error.status === 404) {
    return "review.error.gone";
  }
  return error.status === 429 ? "review.error.limited" : "review.error.send";
}

/** The same failures, worded for a challenge rather than a prompt. */
export function challengeErrorKey(error: unknown): MessageKey {
  const key = sendErrorKey(error);
  if (key === "review.error.notReady") {
    return "review.challenge.error.notReady";
  }
  return key === "review.error.gone" ? "review.challenge.error.gone" : key;
}

async function readNextDue(): Promise<string | null> {
  try {
    return (await getReviewSummary()).nextDueAt;
  } catch {
    return null;
  }
}

/** Sends to the endpoint of whatever is in focus and resolves to the event its reply becomes. */
function postAnswer(
  flow: ReviewFlow,
  answer: string,
  input: AttemptInput,
): Promise<ReviewFlowEvent> {
  if (flow.kind === "challenge") {
    return attemptChallenge(flow.challenge.challengeId, answer, input).then(
      (outcome): ReviewFlowEvent => ({ type: "CHALLENGE_REPLIED", answer, outcome }),
      (error: unknown): ReviewFlowEvent => ({
        type: "SEND_FAILED",
        error: challengeErrorKey(error),
      }),
    );
  }
  const itemId = flow.kind === "prompt" ? flow.prompt.itemId : "";
  return answerReview(itemId, answer).then(
    (reply): ReviewFlowEvent => ({ type: "REPLIED", answer, reply }),
    (error: unknown): ReviewFlowEvent => ({ type: "SEND_FAILED", error: sendErrorKey(error) }),
  );
}

function canSend(flow: ReviewFlow, answer: string): boolean {
  const focused = flow.kind === "prompt" || flow.kind === "challenge";
  return focused && flow.phase === "answering" && answer.trim() !== "";
}

/** Loads the next item: a recall prompt or a challenge, as the server interleaves them; null when nothing is due. */
async function loadUpNext(
  dispatch: Dispatch<ReviewFlowEvent>,
  alive: { readonly current: boolean },
  setNextDueAt: (due: string | null) => void,
): Promise<void> {
  const next = await getUpNext();
  if (next === null) {
    const due = await readNextDue();
    if (alive.current) setNextDueAt(due);
  }
  if (!alive.current) return;
  if (next?.kind === "challenge" && next.challenge !== null) {
    dispatch({ type: "CHALLENGE_LOADED", challenge: next.challenge });
  } else {
    dispatch({ type: "LOADED", prompt: next?.recall ?? null });
  }
}

/** Drives the one-item flow over /review/up-next; a recall answer or a challenge attempt, then the reply's mode. */
export function useReviewFlow(): ReviewFlowControls {
  const [flow, dispatch] = useReducer(reviewFlow, INITIAL_FLOW);
  const [nextDueAt, setNextDueAt] = useState<string | null>(null);
  const alive = useRef(true);

  const load = useCallback(() => {
    dispatch({ type: "LOAD" });
    loadUpNext(dispatch, alive, setNextDueAt).catch(() => {
      if (alive.current) dispatch({ type: "LOAD_FAILED" });
    });
  }, []);

  const send = useCallback(
    (answer: string, input: AttemptInput = "text") => {
      if (!canSend(flow, answer)) {
        return;
      }
      dispatch({ type: "SEND" });
      void postAnswer(flow, answer.trim(), input).then((event) => {
        if (alive.current) dispatch(event);
      });
    },
    [flow],
  );

  const again = useCallback(() => {
    dispatch({ type: "AGAIN" });
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  return { flow, nextDueAt, load, send, again };
}
