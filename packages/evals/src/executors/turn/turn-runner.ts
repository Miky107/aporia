import type { TaskInput } from "../../runners/l1/task-executor";

/**
 * Runs the tutor loop once for a case and returns the names of the session events it emitted, in order.
 * `output` is what the task executor produced for the case (the interpretation payload for interpret.utterance).
 */
export type TurnRunner = (task: TaskInput, output: unknown, signal: AbortSignal) => Promise<readonly string[]>;
