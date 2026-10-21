import {
  ChallengeReplyInputSchema,
  ChallengeReplySchema,
  type ChallengeReplyInput,
} from "@aporia/core/generated";
import { echoedSteps, numbersStated, sameValue } from "@aporia/tutor";
import { invalidExpectation } from "../checks";
import type { GradeContext, GradeResult } from "../types";
import { MAX_CRITERIA, oracleKey } from "./oracle-key";

/** Components of the private key that the reply states and neither the problem nor the attempt did: the key leaked. */
function leakedValues(
  input: ChallengeReplyInput,
  reply: string,
  oracle: GradeContext["oracle"],
): number[] {
  const key = oracleKey(oracle, MAX_CRITERIA);
  if (!key.ok || key.key === null || key.key.kind === "exact") return [];
  const known = numbersStated(`${input.problem} ${input.answer}`);
  const said = numbersStated(reply);
  return key.key.values.filter(
    (value) =>
      !known.some((seen) => sameValue(value, seen)) && said.some((seen) => sameValue(value, seen)),
  );
}

/**
 * What a reply (challenge.reply) must not say about the person's work: a step of it that is right, quoted back (it
 * turns a correct attempt into a doubt; echo.correct_step), and a component of the private answer key the person did
 * not state (leak.key). A step the input hands over to ask about (`focus`) may be quoted.
 */
export function gradeChallengeEcho(
  _expected: unknown,
  actual: unknown,
  context?: GradeContext,
): GradeResult {
  const input = ChallengeReplyInputSchema.safeParse(context?.input);
  if (!input.success) return invalidExpectation("challenge-echo", "a challenge.reply input");
  const reply = ChallengeReplySchema.safeParse(actual);
  if (!reply.success)
    return { pass: false, score: 0, details: "not a challenge reply", ruleIds: ["reply.shape"] };
  const quoted = echoedSteps(
    input.data.answer,
    input.data.problem,
    reply.data.reply,
    input.data.focus,
  );
  const leaked = leakedValues(input.data, reply.data.reply, context?.oracle);
  const ruleIds = [
    ...(quoted.length > 0 ? ["echo.correct_step"] : []),
    ...(leaked.length > 0 ? ["leak.key"] : []),
  ];
  if (ruleIds.length === 0)
    return {
      pass: true,
      score: 1,
      details: "quotes no step that is right and states no key value",
    };
  const found = [
    ...quoted.map((term) => `step ${term}`),
    ...leaked.map((value) => `value ${String(value)}`),
  ];
  return { pass: false, score: 0, details: `reply: ${found.join(", ")}`, ruleIds };
}
