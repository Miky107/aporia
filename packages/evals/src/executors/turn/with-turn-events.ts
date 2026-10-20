import type { ExecOutcome } from "../../domain/exec";
import type { GraderId } from "../../graders/ids";
import type { TaskExecutor } from "../../runners/l1/task-executor";
import type { TurnRunner } from "./turn-runner";

const EVENT_GRADERS: readonly GraderId[] = ["event-emitted", "event-absent"];

export const needsTurnEvents = (graders: readonly GraderId[] | undefined): boolean => EVENT_GRADERS.some((id) => graders?.includes(id) === true);

/**
 * Decorator: for a case that lists an event grader, runs the tutor loop after the task executor and attaches the
 * emitted event names to `meta.events`. The task output stays the `actual`; every other case passes through untouched.
 */
export function withTurnEvents(inner: TaskExecutor, runTurn: TurnRunner): TaskExecutor {
  return {
    name: inner.name,
    execute: async (task, signal): Promise<ExecOutcome> => {
      const outcome = await inner.execute(task, signal);
      if (!needsTurnEvents(task.graders)) return outcome;
      const events = await runTurn(task, outcome.output, signal);
      return { output: outcome.output, meta: { ...outcome.meta, events } };
    },
  };
}
