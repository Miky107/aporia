import type { GraderId } from "../../graders/ids";
import { invalidExpectation } from "../../graders/checks";
import { GRADERS } from "../../graders/registry";
import type { GradeResult } from "../../graders/types";
import type { CheckResult } from "../../report/types";
import { expectationFor, ungradedKeys } from "./expectations";

/** The part of an eval case that grading needs. */
export interface GradeSpec {
  readonly expect: Readonly<Record<string, unknown>>;
  readonly graders: readonly GraderId[];
}

/**
 * Grades one output against one expectation set. Passes only when every listed grader passes
 * and every `expect` key is covered by a grader. The score is the mean of the sub-scores.
 */
export function gradeExpectations(
  id: string,
  spec: GradeSpec,
  output: unknown,
  outputSchema?: Readonly<Record<string, unknown>>,
): CheckResult {
  const outcomes = spec.graders.map((grader) => ({
    grader,
    result: gradeOne(grader, spec.expect, output, outputSchema),
  }));
  const ungraded = ungradedKeys(spec.expect, spec.graders);
  const errors = [
    ...ungraded.map((key) => `expect.${key} is not graded by any listed grader`),
    ...outcomes.filter((outcome) => !outcome.result.pass).map((outcome) => `${outcome.grader}: ${outcome.result.details}`),
  ];
  const scores = [...outcomes.map((outcome) => outcome.result.score), ...ungraded.map(() => 0)];
  const score = scores.length === 0 ? 1 : scores.reduce((sum, value) => sum + value, 0) / scores.length;
  return { id, pass: errors.length === 0, score, details: errors.length === 0 ? "ok" : errors.join("; ") };
}

function gradeOne(
  grader: GraderId,
  expect: Readonly<Record<string, unknown>>,
  output: unknown,
  outputSchema: Readonly<Record<string, unknown>> | undefined,
): GradeResult {
  if (grader === "schema" && outputSchema === undefined) {
    return invalidExpectation("schema", "an output schema for the task");
  }
  return GRADERS[grader](expectationFor(grader, expect, outputSchema), output);
}
