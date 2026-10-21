import type { ReviewPrompt, ReviewReply } from "@aporia/core/generated";

import type { MessageKey } from "../../i18n/en";
import { onChallengeReplied, startChallenge } from "./challengeFlow";
import type { ChallengeFlow, ChallengeFlowEvent } from "./challengeFlow";

/** What follows a reply: the same prompt again now, or the next prompt (this one returns at `nextDueAt`). */
export type NextStep = "again" | "next";

/** How the server says the reply continues: a closed question, a pointer to look at next, or back to the thread. */
export type ReplyMode = ReviewReply["mode"];

export interface RepliedAnswer {
  readonly answer: string;
  readonly reply: string;
  readonly nextDueAt: string;
  readonly mode: ReplyMode;
  readonly step: NextStep;
}

export type PromptPhase = "answering" | "sending" | "replied";

export type ReviewFlow =
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | { readonly kind: "none" }
  | {
      readonly kind: "prompt";
      readonly prompt: ReviewPrompt;
      readonly phase: PromptPhase;
      readonly replied: RepliedAnswer | null;
      readonly error: MessageKey | null;
    }
  | ChallengeFlow;

export type ReviewFlowEvent =
  | { readonly type: "LOAD" }
  | { readonly type: "LOADED"; readonly prompt: ReviewPrompt | null }
  | { readonly type: "LOAD_FAILED" }
  | { readonly type: "SEND" }
  | { readonly type: "REPLIED"; readonly answer: string; readonly reply: ReviewReply }
  | { readonly type: "SEND_FAILED"; readonly error: MessageKey }
  | { readonly type: "AGAIN" }
  | ChallengeFlowEvent;

export const INITIAL_FLOW: ReviewFlow = { kind: "loading" };

/** A clarifying question is answered on the same prompt; a follow-up or a move-on lets the person go to the next one. */
export function nextStepOf(mode: ReplyMode): NextStep {
  return mode === "clarify" ? "again" : "next";
}

/** Sending, a failed send and answering again work the same way on a recall prompt and on a challenge. */
function onAnswer(flow: ReviewFlow, event: ReviewFlowEvent): ReviewFlow {
  if (flow.kind !== "prompt" && flow.kind !== "challenge") {
    return flow;
  }
  switch (event.type) {
    case "SEND":
      return flow.phase === "answering" ? { ...flow, phase: "sending", error: null } : flow;
    case "SEND_FAILED":
      return { ...flow, phase: "answering", error: event.error };
    case "AGAIN":
      return { ...flow, phase: "answering", error: null };
    default:
      return onReply(flow, event);
  }
}

/** A reply only lands on the kind of item it answers. */
function onReply(flow: ReviewFlow, event: ReviewFlowEvent): ReviewFlow {
  if (event.type === "REPLIED" && flow.kind === "prompt") {
    return onReplied(flow, event.answer, event.reply);
  }
  if (event.type === "CHALLENGE_REPLIED" && flow.kind === "challenge") {
    return onChallengeReplied(flow, event.answer, event.outcome);
  }
  return flow;
}

type PromptFlow = Extract<ReviewFlow, { kind: "prompt" }>;

function onReplied(flow: PromptFlow, answer: string, reply: ReviewReply): ReviewFlow {
  const { nextDueAt, mode } = reply;
  const replied = { answer, reply: reply.reply, nextDueAt, mode, step: nextStepOf(mode) };
  return { ...flow, phase: "replied", replied, error: null };
}

/** The one-item review flow (a recall prompt or a challenge). No event ever carries a score or a verdict; a reply is a note and a date. */
export function reviewFlow(flow: ReviewFlow, event: ReviewFlowEvent): ReviewFlow {
  switch (event.type) {
    case "LOAD":
      return { kind: "loading" };
    case "LOADED":
      return event.prompt === null
        ? { kind: "none" }
        : { kind: "prompt", prompt: event.prompt, phase: "answering", replied: null, error: null };
    case "CHALLENGE_LOADED":
      return startChallenge(event.challenge);
    case "LOAD_FAILED":
      return { kind: "error" };
    default:
      return onAnswer(flow, event);
  }
}
