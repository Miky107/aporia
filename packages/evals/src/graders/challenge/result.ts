import {
  ChallengeInterpretInputSchema,
  ChallengeReplyInputSchema,
  type ChallengeInterpretInput,
  type ChallengeReplyInput,
} from "@aporia/core/generated";
import { checkAnswer, workShown } from "@aporia/tutor";
import { invalidExpectation } from "../checks";
import type { GradeContext, GradeResult } from "../types";
import { MAX_CRITERIA, oracleKey } from "./oracle-key";

const RESULTS: readonly string[] = ["matches", "differs", "not_found", "not_checked"];
type Input = ChallengeInterpretInput | ChallengeReplyInput;

function inputOf(raw: GradeContext["input"]): Input | null {
  const reading = ChallengeInterpretInputSchema.safeParse(raw);
  if (reading.success) return reading.data;
  const reply = ChallengeReplyInputSchema.safeParse(raw);
  return reply.success ? reply.data : null;
}

/** The rule ids the checker, the input and the author's labels disagree on. */
function disagreements(
  input: Input,
  oracle: Readonly<Record<string, unknown>>,
  want: string,
): string[] {
  const key = oracleKey(oracle, "lookFor" in input ? input.lookFor.length : MAX_CRITERIA);
  if (!key.ok) return [key.reason];
  const shown = oracle["workShown"];
  const rules: [boolean, string][] = [
    [checkAnswer(key.key, input.answer) !== want, "result.checker"],
    [input.resultCheck !== want, "result.input"],
    [typeof shown === "boolean" && workShown(input.answer) !== shown, "result.work_shown"],
    [
      typeof shown === "boolean" && "workShown" in input && input.workShown !== shown,
      "result.work_input",
    ],
  ];
  return rules.filter(([broken]) => broken).map(([, rule]) => rule);
}

/**
 * The code's check of a final result, against what the case author knows. The oracle holds the private key (`check`,
 * written like a draft's), the verdict the author knows it must give (`result`) and, when the attempt has steps,
 * `workShown`. The grader runs the real checker on the attempt and compares it with the author, then compares the input
 * the model receives with both: a regression in the checker or in how the server fills the input fails here, not in a
 * learner's session (ADR-008: a deterministic verifier decides, the model reads its outcome).
 */
export function gradeChallengeResult(
  _expected: unknown,
  _actual: unknown,
  context?: GradeContext,
): GradeResult {
  const input = inputOf(context?.input);
  if (input === null)
    return invalidExpectation("challenge-result", "a challenge.interpret or challenge.reply input");
  const want = context?.oracle?.["result"];
  if (typeof want !== "string" || !RESULTS.includes(want) || context?.oracle === undefined) {
    return invalidExpectation(
      "challenge-result",
      "an oracle result: matches, differs, not_found or not_checked",
    );
  }
  const ruleIds = disagreements(input, context.oracle, want);
  if (ruleIds.length === 0)
    return { pass: true, score: 1, details: `the checker reads ${want} and the input says so` };
  return { pass: false, score: 0, details: `result check: ${ruleIds.join(", ")}`, ruleIds };
}
