import { CASSETTES_DIR, FIXTURES_DIR } from "../paths";
import { createRecordingExecutor, createReplayExecutor, createRuntimeExecutorFromEnv, isRecording } from "../executors/index";
import { createFixtureExecutor } from "../runners/l1/index";
import type { TaskExecutor } from "../runners/l1/task-executor";
import { createRecordingSessionDriver, createReplaySessionDriver } from "../runners/l2/drivers/event-log";
import { createRuntimeSessionDriver } from "../runners/l2/drivers/runtime";
import { createScriptedSessionDriver } from "../runners/l2/drivers/scripted";
import type { SessionDriver } from "../runners/l2/session-driver";
import type { ExecutorName } from "./args";

type Env = Readonly<Record<string, string | undefined>>;

const L1: Readonly<Record<ExecutorName, (env: Env) => TaskExecutor>> = {
  fixture: () => createFixtureExecutor(FIXTURES_DIR),
  replay: () => createReplayExecutor(CASSETTES_DIR),
  runtime: (env) => createRuntimeExecutorFromEnv(env),
};

const L2: Readonly<Record<ExecutorName, (env: Env) => SessionDriver>> = {
  fixture: () => createScriptedSessionDriver(),
  replay: () => createReplaySessionDriver(CASSETTES_DIR),
  runtime: (env) => createRuntimeSessionDriver(env),
};

/** Recording only wraps sources that produce something new; recording a replay would rewrite its own input. */
const recordable = (name: ExecutorName, env: Env): boolean => isRecording(env) && name !== "replay";

/** The L1 task executor for `--executor`; `APORIA_EVALS_RECORD=1` persists each outcome as a cassette. */
export function buildTaskExecutor(name: ExecutorName, env: Env): TaskExecutor {
  const inner = L1[name](env);
  return recordable(name, env) ? createRecordingExecutor(inner, CASSETTES_DIR) : inner;
}

/** The L2 session driver for `--executor`; `APORIA_EVALS_RECORD=1` persists each event log. */
export function buildSessionDriver(name: ExecutorName, env: Env): SessionDriver {
  const inner = L2[name](env);
  return recordable(name, env) ? createRecordingSessionDriver(inner, CASSETTES_DIR) : inner;
}
