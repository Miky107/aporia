import type { ChallengeWriteInput } from "@aporia/core/generated";

/** What each rejection code asks of the next draft, in plain words for the writer. Unknown codes are passed through as they are. */
export const REPAIR_HINTS: Readonly<Record<string, string>> = {
  "novelty.overlap":
    "wording and structure are too close to the worked example or an earlier challenge: change the situation and the shape of the question, not only the nouns",
  "novelty.numbers":
    "it reuses distinctive numbers of the worked example or an earlier challenge: use different numbers",
  "leak.value": "the result is written in the problem: remove it",
  "check.answer": "the answer key and the answer claim disagree: write the same expression in both",
  "check.criteria":
    "check.criteria must list one or more valid indexes of lookFor, never an explanation criterion",
  "check.shape":
    "check.values has the wrong shape for its kind: numeric takes one expression, vector two to eight, exact one to eight short forms, none takes none",
  "check.parse": "an expression in check.values cannot be read: use plain arithmetic over numbers",
  "check.evaluate":
    "an expression in check.values cannot be evaluated: use plain arithmetic over numbers",
  "grounding.mode": "answer.claim.grounding must be mode computed with an expr",
  "grounding.parse":
    "answer.claim.grounding.expr cannot be read: use plain arithmetic over numbers",
  "grounding.evaluate":
    "answer.claim.grounding.expr cannot be evaluated: use plain arithmetic over numbers",
  "echo.frame": "echo frame exactly as the state gives it",
  "echo.kind": "echo kind exactly as the state gives it",
  "frame.mode": "frame must follow the thread mode in the state",
  "level.range": "echo level exactly as the state gives it",
};

/** What to fix, one line per rejection code. The rejected problem itself travels separately, as untrusted data. */
export function repairReasons(repair: NonNullable<ChallengeWriteInput["repair"]>): string {
  return [
    "It was rejected because:",
    ...repair.reasons.map((code) => `- ${code}: ${REPAIR_HINTS[code] ?? "fix it"}`),
  ].join("\n");
}
