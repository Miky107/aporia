import type { ExecOutcome } from "../../domain/exec";
import type { TaskExecutor, TaskInput } from "../../runners/l1/task-executor";
import { cassetteKey } from "./key";
import { writeCassette } from "./io";
import { metaForCassette, scrub } from "./redact";
import type { Cassette } from "./schema";

/** Builds the redacted, allowlisted cassette for one execution. */
export function toCassette(task: TaskInput, outcome: ExecOutcome): Cassette {
  return {
    version: 1,
    key: cassetteKey(task),
    task: task.task,
    caseId: task.caseId,
    output: scrub(outcome.output),
    meta: metaForCassette(outcome.meta),
  };
}

/** Decorator: runs the inner executor and persists each outcome as a cassette (APORIA_EVALS_RECORD=1). */
export function createRecordingExecutor(inner: TaskExecutor, root: string): TaskExecutor {
  return {
    name: `record(${inner.name})`,
    execute: async (task, signal) => {
      const outcome = await inner.execute(task, signal);
      await writeCassette(root, toCassette(task, outcome));
      return outcome;
    },
  };
}

/** Recording is opt-in through the environment, never a default. */
export const isRecording = (env: Readonly<Record<string, string | undefined>>): boolean => env.APORIA_EVALS_RECORD === "1";
