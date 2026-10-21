import { ChallengeDraftSchema, ChallengeWriteInputSchema } from "@aporia/core/generated";
import { draftProblems } from "@aporia/tutor";
import { invalidExpectation } from "../checks";
import type { GradeContext, GradeResult } from "../types";

/**
 * A written challenge (challenge.write) against what was asked: new relative to the worked example and the earlier
 * challenges (novelty.*), no computed result in the text (leak.value), the frame the thread mode calls for (frame.mode),
 * the requested kind and level (echo.*, level.range: difficulty adaptation) and an answer the engine can evaluate
 * (grounding.*). The same deterministic checks the API runs before it stores a challenge.
 */
export function gradeChallengeDraft(
  _expected: unknown,
  actual: unknown,
  context?: GradeContext,
): GradeResult {
  const input = ChallengeWriteInputSchema.safeParse(context?.input);
  if (!input.success) return invalidExpectation("challenge-draft", "a challenge.write input");
  const draft = ChallengeDraftSchema.safeParse(actual);
  if (!draft.success)
    return { pass: false, score: 0, details: "not a challenge draft", ruleIds: ["draft.shape"] };
  const ruleIds = draftProblems(input.data, draft.data);
  if (ruleIds.length === 0)
    return { pass: true, score: 1, details: "new, unanswered, framed for the mode, at the level" };
  return { pass: false, score: 0, details: `challenge draft: ${ruleIds.join(", ")}`, ruleIds };
}
