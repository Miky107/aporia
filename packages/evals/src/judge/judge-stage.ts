import type { JudgeInput } from "@aporia/core/generated";
import type { ExecJudge, ExecOutcome } from "../domain/exec";
import { caseLang } from "../graders/text/case-lang";
import { oracleOf, type TaskExecutor, type TaskInput } from "../runners/l1/task-executor";
import type { Judge } from "./judge";
import { RUBRIC_VERSION } from "./rubric";

const DEFAULT_LANG = "en";

const isErrorOutput = (output: unknown): boolean => typeof output === "object" && output !== null && "error" in output;

/** What the judge is shown: the case, its hidden oracle and the output under review. */
export function requestOf(task: TaskInput, output: unknown): JudgeInput {
  const oracle = oracleOf(task);
  const lang = caseLang(undefined, { ...(oracle === undefined ? {} : { oracle }), input: task.input }) ?? DEFAULT_LANG;
  return { caseId: task.caseId, task: task.task, lang, input: { ...task.input }, ...(oracle === undefined ? {} : { oracle: { ...oracle } }), actual: output };
}

const failedVerdict = (error: unknown): ExecJudge => ({
  pass: false,
  score: 0,
  rationale: `judge call failed: ${error instanceof Error ? error.message : String(error)}`,
  rubricVersion: RUBRIC_VERSION,
});

/**
 * Decorator (async pre-stage of the sync `judge` grader): for a case that lists `judge`, asks the judge for a verdict
 * and stores it in `meta.judge`. A failing judge call is a failing verdict, never a throw. Outputs that are already
 * execution errors are not judged: the grader then reports the missing verdict.
 */
export function withJudge(inner: TaskExecutor, judge: Judge): TaskExecutor {
  return {
    name: inner.name,
    execute: async (task, signal): Promise<ExecOutcome> => {
      const outcome = await inner.execute(task, signal);
      if (task.graders?.includes("judge") !== true || isErrorOutput(outcome.output) || outcome.meta.judge !== undefined) return outcome;
      const verdict = await judge(requestOf(task, outcome.output), signal).catch(failedVerdict);
      return { output: outcome.output, meta: { ...outcome.meta, judge: verdict } };
    },
  };
}
