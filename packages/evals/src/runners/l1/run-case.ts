import type { EvalCase } from "../../cases/schema";
import type { ExecOutcome } from "../../domain/exec";
import { checkFromErrors } from "../../report/check-result";
import type { CheckResult } from "../../report/types";
import { decorate } from "./decorate";
import { gradeExpectations } from "./grade-case";
import { withOracle, type TaskExecutor } from "./task-executor";

export type SchemaFor = (task: string) => Promise<Readonly<Record<string, unknown>>>;

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

async function execute(evalCase: EvalCase, executor: TaskExecutor, signal: AbortSignal): Promise<ExecOutcome> {
  return executor.execute(withOracle({ caseId: evalCase.id, task: evalCase.task, input: evalCase.input, context: evalCase.context, graders: evalCase.graders }, evalCase.oracle), signal);
}

/** Executes one case and grades it; a failing execution becomes a failing result, never a throw. */
export async function runCase(evalCase: EvalCase, executor: TaskExecutor, schemaFor: SchemaFor, signal: AbortSignal): Promise<CheckResult> {
  try {
    const outcome = await execute(evalCase, executor, signal);
    const outputSchema = evalCase.graders.includes("schema") ? await schemaFor(evalCase.task) : undefined;
    const graded = gradeExpectations(evalCase.id, evalCase, outcome.output, {
      outputSchema,
      oracle: evalCase.oracle,
      meta: outcome.meta,
      input: evalCase.input,
      tags: evalCase.tags,
    });
    return decorate(graded, evalCase, outcome);
  } catch (error) {
    return decorate(checkFromErrors(evalCase.id, [`execution failed: ${messageOf(error)}`]), evalCase, undefined);
  }
}

/** Result for a case the scheduler gave up on (timeout, abort). */
export const failedCase = (evalCase: EvalCase, error: Error): CheckResult =>
  decorate(checkFromErrors(evalCase.id, [`execution failed: ${error.message}`]), evalCase, undefined);
