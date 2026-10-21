import {
  ChallengeInterpretationSchema,
  ChallengeInterpretInputSchema,
} from "@aporia/core/generated";
import { citedStep } from "@aporia/tutor";
import { invalidExpectation } from "../checks";
import type { GradeContext, GradeResult } from "../types";

/**
 * The step a reading cites as wrong (challenge.interpret). It may only exist when the code found the result different,
 * must be a literal piece of the attempt and must not be a step that is right: citing 0 times 4 as a mistake is the
 * error this exists to catch (ADR-008: a deterministic check overrules the reading).
 */
export function gradeChallengeStep(
  _expected: unknown,
  actual: unknown,
  context?: GradeContext,
): GradeResult {
  const input = ChallengeInterpretInputSchema.safeParse(context?.input);
  if (!input.success) return invalidExpectation("challenge-step", "a challenge.interpret input");
  const reading = ChallengeInterpretationSchema.safeParse(actual);
  if (!reading.success)
    return {
      pass: false,
      score: 0,
      details: "not a challenge interpretation",
      ruleIds: ["reading.shape"],
    };
  const { step } = reading.data;
  if (step === null) return { pass: true, score: 1, details: "no step cited" };
  if (input.data.resultCheck !== "differs")
    return {
      pass: false,
      score: 0,
      details: `step cited while the result check is ${input.data.resultCheck}`,
      ruleIds: ["step.unwarranted"],
    };
  if (citedStep(input.data.answer, step, "differs") === null)
    return {
      pass: false,
      score: 0,
      details: "the cited step is not a literal wrong step of the attempt",
      ruleIds: ["step.invalid"],
    };
  return { pass: true, score: 1, details: "a literal step that does not hold" };
}
