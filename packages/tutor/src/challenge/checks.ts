import type { ChallengeDraft, ChallengeWriteInput } from "@aporia/core/generated";
import { keyProblems } from "./answer-key.js";
import { noveltyProblems } from "./novelty.js";
import { groundedValue, leaksValue } from "./value.js";

export { groundedValue, leaksValue, sameValue, type Grounded } from "./value.js";

/** Deterministic checks on a written challenge, shared by the API (retry before storing) and the eval graders. */

export type ThreadMode = ChallengeWriteInput["mode"];
export type ChallengeFrame = ChallengeWriteInput["frame"];

/** What the person produces follows the thread mode; the model never picks it. */
export const FRAME_FOR_MODE: Readonly<Record<ThreadMode, ChallengeFrame>> = {
  learn: "problem",
  practice: "problem",
  studio: "design_constraint",
  research: "test_design",
  debug: "fault_diagnosis",
};

export const frameForMode = (mode: ThreadMode): ChallengeFrame => FRAME_FOR_MODE[mode];

function echoProblems(input: ChallengeWriteInput, draft: ChallengeDraft): string[] {
  return [
    ...(draft.frame !== input.frame ? ["echo.frame"] : []),
    ...(draft.frame !== frameForMode(input.mode) ? ["frame.mode"] : []),
    ...(draft.kind !== input.kind ? ["echo.kind"] : []),
    ...(draft.level !== input.level ? ["level.range"] : []),
  ];
}

function answerProblems(draft: ChallengeDraft): string[] {
  const grounded = groundedValue(draft);
  if (!grounded.ok) return [grounded.reason];
  const expr = draft.answer?.claim.grounding.expr ?? "";
  return grounded.value !== null && leaksValue(draft.problem, grounded.value, expr)
    ? ["leak.value"]
    : [];
}

/** Every reason the draft cannot be shown; empty when it passes. The rejected draft of a retry is a source too, so a retry changes the problem. */
export function draftProblems(input: ChallengeWriteInput, draft: ChallengeDraft): string[] {
  const rejected = input.repair === null ? [] : [input.repair.problem];
  const sources = [
    input.original.title,
    ...input.original.learnerWords,
    ...input.previous,
    ...rejected,
  ];
  const problems = [
    ...echoProblems(input, draft),
    ...answerProblems(draft),
    ...keyProblems(draft),
    ...noveltyProblems(draft.problem, sources),
  ];
  return [...new Set(problems)];
}
