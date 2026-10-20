import type { ExecOutcome } from "../../domain/exec";
import type { GraderId } from "../../graders/ids";

/** What an executor receives for one eval case: the case input and its context, nothing else. */
export interface TaskInput {
  readonly caseId: string;
  readonly task: string;
  readonly input: Readonly<Record<string, unknown>>;
  readonly context: Readonly<Record<string, unknown>>;
  /** Graders the case lists, so decorators can run the extra stage a grader needs (turn events, judge). */
  readonly graders?: readonly GraderId[];
}

type Oracle = Readonly<Record<string, unknown>>;
const ORACLES = new WeakMap<TaskInput, Oracle>();

/**
 * Attaches the case oracle to a task out of band: it is not a property of the task, so it never serializes into an
 * executor request. Only the judge stage reads it back, with `oracleOf`.
 */
export function withOracle(task: TaskInput, oracle: Oracle | undefined): TaskInput {
  if (oracle !== undefined) ORACLES.set(task, oracle);
  return task;
}

export const oracleOf = (task: TaskInput): Oracle | undefined => ORACLES.get(task);

/**
 * Port between the L1 runner and whatever produces task output (a model, a fixture, a cassette).
 * `signal` aborts the execution (per-case timeout, run cancellation); failures are values in `output`, not throws.
 */
export interface TaskExecutor {
  readonly name: string;
  execute(task: TaskInput, signal: AbortSignal): Promise<ExecOutcome>;
}
