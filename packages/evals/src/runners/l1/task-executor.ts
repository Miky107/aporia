import type { ExecOutcome } from "../../domain/exec";

/** What an executor receives for one eval case: the case input and its context, nothing else. */
export interface TaskInput {
  readonly caseId: string;
  readonly task: string;
  readonly input: Readonly<Record<string, unknown>>;
  readonly context: Readonly<Record<string, unknown>>;
}

/**
 * Port between the L1 runner and whatever produces task output (a model, a fixture, a cassette).
 * `signal` aborts the execution (per-case timeout, run cancellation); failures are values in `output`, not throws.
 */
export interface TaskExecutor {
  readonly name: string;
  execute(task: TaskInput, signal: AbortSignal): Promise<ExecOutcome>;
}
