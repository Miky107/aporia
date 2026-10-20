import { CASSETTES_DIR, FIXTURES_DIR } from "../paths";
import { createRecordingExecutor, createReplayExecutor, createRuntimeExecutor, isRecording } from "../executors/index";
import { runtimeFromEnv } from "../executors/runtime/from-env";
import { createRuntimeTurnRunner, createScriptedTurnRunner, withTurnEvents, type TurnRunner } from "../executors/turn/index";
import { createRuntimeJudge, withJudge, type Judge } from "../judge/index";
import { createFixtureExecutor } from "../runners/l1/index";
import type { TaskExecutor } from "../runners/l1/task-executor";
import { createRecordingSessionDriver, createReplaySessionDriver } from "../runners/l2/drivers/event-log";
import { createRuntimeSessionDriver } from "../runners/l2/drivers/runtime";
import { createScriptedSessionDriver } from "../runners/l2/drivers/scripted";
import type { SessionDriver } from "../runners/l2/session-driver";
import type { ExecutorName } from "./args";

type Env = Readonly<Record<string, string | undefined>>;

/** One L1 lane: where task output comes from, how a tutor turn runs for event cases, and (live lanes only) the rubric judge. */
interface Lane {
  readonly executor: TaskExecutor;
  readonly turn: TurnRunner;
  readonly judge?: Judge;
}

const L1: Readonly<Record<ExecutorName, (env: Env) => Lane>> = {
  fixture: () => ({ executor: createFixtureExecutor(FIXTURES_DIR), turn: createScriptedTurnRunner() }),
  replay: () => ({ executor: createReplayExecutor(CASSETTES_DIR), turn: createScriptedTurnRunner() }),
  runtime: (env) => {
    const live = runtimeFromEnv(env);
    return { executor: createRuntimeExecutor(live), turn: createRuntimeTurnRunner(live), judge: createRuntimeJudge(live) };
  },
};

const L2: Readonly<Record<ExecutorName, (env: Env) => SessionDriver>> = {
  fixture: () => createScriptedSessionDriver(),
  replay: () => createReplaySessionDriver(CASSETTES_DIR),
  runtime: (env) => createRuntimeSessionDriver(env),
};

/** Recording only wraps sources that produce something new; recording a replay would rewrite its own input. */
const recordable = (name: ExecutorName, env: Env): boolean => isRecording(env) && name !== "replay";

/**
 * The L1 task executor for `--executor`; `APORIA_EVALS_RECORD=1` persists each task outcome as a cassette.
 * Turn events and the judge verdict are attached outside the recorder: they are run-time observations, not task output.
 */
export function buildTaskExecutor(name: ExecutorName, env: Env): TaskExecutor {
  const lane = L1[name](env);
  const base = recordable(name, env) ? createRecordingExecutor(lane.executor, CASSETTES_DIR) : lane.executor;
  const withEvents = withTurnEvents(base, lane.turn);
  return lane.judge === undefined ? withEvents : withJudge(withEvents, lane.judge);
}

/** The L2 session driver for `--executor`; `APORIA_EVALS_RECORD=1` persists each event log. */
export function buildSessionDriver(name: ExecutorName, env: Env): SessionDriver {
  const inner = L2[name](env);
  return recordable(name, env) ? createRecordingSessionDriver(inner, CASSETTES_DIR) : inner;
}
