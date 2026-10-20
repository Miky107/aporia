import type { ExecMeta } from "../../domain/exec";
import { invalidExpectation } from "../../graders/checks";
import type { GraderId, ImplementedGraderId } from "../../graders/ids";
import { GRADERS } from "../../graders/registry";
import type { GradeContext, GradeResult } from "../../graders/types";
import type { CheckResult, GraderOutcome } from "../../report/types";
import { partitionGraders } from "./deferral";
import { expectationFor, ungradedKeys } from "./expectations";

/** The part of an eval case that grading needs. */
export interface GradeSpec {
  readonly expect: Readonly<Record<string, unknown>>;
  readonly graders: readonly GraderId[];
}

/** Everything besides the output that graders may read. Never sent to a model. */
export interface GradeInputs {
  readonly outputSchema?: Readonly<Record<string, unknown>> | undefined;
  readonly oracle?: Readonly<Record<string, unknown>> | undefined;
  readonly meta?: ExecMeta | undefined;
  readonly input?: Readonly<Record<string, unknown>> | undefined;
  readonly tags?: readonly string[] | undefined;
}

interface Outcome {
  readonly grader: ImplementedGraderId;
  readonly result: GradeResult;
}

function contextOf(inputs: GradeInputs): GradeContext {
  return {
    ...(inputs.oracle === undefined ? {} : { oracle: inputs.oracle }),
    ...(inputs.meta === undefined ? {} : { meta: inputs.meta }),
    ...(inputs.input === undefined ? {} : { input: inputs.input }),
    ...(inputs.tags === undefined ? {} : { tags: inputs.tags }),
  };
}

function gradeOne(grader: ImplementedGraderId, plan: { readonly spec: GradeSpec; readonly runnable: readonly ImplementedGraderId[] }, output: unknown, inputs: GradeInputs): GradeResult {
  if (grader === "schema" && inputs.outputSchema === undefined) {
    return invalidExpectation("schema", "an output schema for the task");
  }
  const expected = expectationFor(grader, plan.spec.expect, inputs.outputSchema, plan.runnable);
  return GRADERS[grader](expected, output, contextOf(inputs));
}

const outcomeOf = ({ grader, result }: Outcome): GraderOutcome => ({
  id: grader,
  pass: result.pass,
  score: result.score,
  ...(result.ruleIds === undefined || result.ruleIds.length === 0 ? {} : { ruleIds: result.ruleIds }),
});

const meanOf = (scores: readonly number[]): number => (scores.length === 0 ? 1 : scores.reduce((sum, value) => sum + value, 0) / scores.length);

/**
 * Grades one output against one case. Passes only when every listed grader passes and every `expect` key is covered
 * by a grader. The score is the mean of the sub-scores. Deferred graders (not implemented yet) are left out; when a
 * case lists any, uncovered keys are tolerated because a deferred grader may own them.
 */
export function gradeExpectations(id: string, spec: GradeSpec, output: unknown, inputs: GradeInputs = {}): CheckResult {
  const { runnable, deferred } = partitionGraders(spec.graders);
  const outcomes = runnable.map((grader): Outcome => ({ grader, result: gradeOne(grader, { spec, runnable }, output, inputs) }));
  const ungraded = deferred.length > 0 ? [] : ungradedKeys(spec.expect, runnable);
  const failures = outcomes.filter((outcome) => !outcome.result.pass);
  const errors = [...ungraded.map((key) => `expect.${key} is not graded by any listed grader`), ...failures.map((o) => `${o.grader}: ${o.result.details}`)];
  const ruleIds = [...new Set(failures.flatMap((o) => o.result.ruleIds ?? []))];
  return {
    id,
    pass: errors.length === 0,
    score: meanOf([...outcomes.map((o) => o.result.score), ...ungraded.map(() => 0)]),
    details: errors.length === 0 ? "ok" : errors.join("; "),
    graders: outcomes.map(outcomeOf),
    ...(ruleIds.length === 0 ? {} : { ruleIds }),
  };
}
