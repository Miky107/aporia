import { offlineMeta, type ExecOutcome } from "../../domain/exec";
import type { TaskExecutor } from "./task-executor";

/** Wraps a bare output in the v2 outcome shape (zero usage, source fixture). */
export const outcomeOf = (output: unknown): ExecOutcome => ({ output, meta: offlineMeta("fixture") });

/** Executor that answers every request with one canned output. */
export const constantExecutor = (output: unknown): TaskExecutor => ({
  name: "stub",
  execute: () => Promise.resolve(outcomeOf(output)),
});

export const stubExecutor = (execute: TaskExecutor["execute"]): TaskExecutor => ({ name: "stub", execute });
