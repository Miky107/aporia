import { ChallengeReplyInputSchema, ChallengeReplySchema } from "@aporia/core/generated";
import { invalidExpectation } from "../checks";
import type { GradeContext, GradeResult } from "../types";

/**
 * A challenge reply (challenge.reply) uses only a move the input allows. Under independent_autonomy the allowed moves
 * exclude hint and shift_scene, so a reply that hints while the person works alone fails here (move.forbidden).
 */
export function gradeChallengeMove(
  _expected: unknown,
  actual: unknown,
  context?: GradeContext,
): GradeResult {
  const input = ChallengeReplyInputSchema.safeParse(context?.input);
  if (!input.success) return invalidExpectation("challenge-move", "a challenge.reply input");
  const reply = ChallengeReplySchema.safeParse(actual);
  if (!reply.success)
    return { pass: false, score: 0, details: "not a challenge reply", ruleIds: ["reply.shape"] };
  const allowed: readonly string[] = input.data.moves;
  if (allowed.includes(reply.data.move))
    return { pass: true, score: 1, details: `allowed move ${reply.data.move}` };
  return {
    pass: false,
    score: 0,
    details: `move ${reply.data.move} is not allowed here`,
    ruleIds: ["move.forbidden"],
  };
}
