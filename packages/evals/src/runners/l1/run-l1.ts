import { loadCases } from "../../cases/load";
import type { EvalCase } from "../../cases/schema";
import { checkFromErrors } from "../../report/check-result";
import type { CheckResult, RunReport } from "../../report/types";
import { gradeExpectations } from "./grade-case";
import { loadOutputSchema } from "./output-schema";
import type { TaskExecutor } from "./task-executor";

export interface RunL1Options {
  readonly contractsDir: string;
  readonly evalsDir: string;
  readonly executor: TaskExecutor;
}

type SchemaLoader = (task: string) => Promise<Readonly<Record<string, unknown>>>;

/** L1 (ADR-021): runs every task eval case through the executor and grades the output. */
export async function runL1(options: RunL1Options): Promise<RunReport> {
  const cases = await loadCases(options.evalsDir);
  const schemaFor = memoize(async (task: string) => loadOutputSchema(options.contractsDir, task));
  const results = await Promise.all(cases.map(async (evalCase) => runCase(evalCase, options.executor, schemaFor)));
  return {
    level: "l1",
    results,
    notes: [`executor: ${options.executor.name}`, `${String(cases.length)} eval cases`],
  };
}

async function runCase(evalCase: EvalCase, executor: TaskExecutor, schemaFor: SchemaLoader): Promise<CheckResult> {
  try {
    const output = await executor.execute({
      caseId: evalCase.id,
      task: evalCase.task,
      input: evalCase.input,
      context: evalCase.context,
    });
    const outputSchema = evalCase.graders.includes("schema") ? await schemaFor(evalCase.task) : undefined;
    return gradeExpectations(evalCase.id, evalCase, output, outputSchema);
  } catch (error) {
    return checkFromErrors(evalCase.id, [`execution failed: ${messageOf(error)}`]);
  }
}

function memoize<A extends string, R>(load: (key: A) => Promise<R>): (key: A) => Promise<R> {
  const cache = new Map<A, Promise<R>>();
  return (key) => {
    const cached = cache.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const loaded = load(key);
    cache.set(key, loaded);
    return loaded;
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
