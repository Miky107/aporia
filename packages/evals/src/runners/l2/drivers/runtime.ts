import { randomUUID } from "node:crypto";
import type { SessionEvent } from "@aporia/core/generated";
import type { Clock } from "@aporia/model-runtime";
import {
  createMemoryContextStore,
  createMemoryEventLog,
  createMemoryGraphReader,
  createMemoryMomentStore,
  createMemoryScheduler,
  createSessionDriver,
  createTutor,
  EMPTY_THREAD,
} from "@aporia/tutor";
import { runtimeFromEnv, type Env } from "../../../executors/runtime/from-env";
import type { SessionDriver } from "../session-driver";

const wallClock: Clock = {
  now: () => Date.now(),
  sleep: (ms, signal) =>
    new Promise((resolve) => {
      const done = (outcome: "elapsed" | "aborted"): void => {
        clearTimeout(timer);
        resolve(outcome);
      };
      const timer = setTimeout(() => {
        done("elapsed");
      }, ms);
      signal?.addEventListener(
        "abort",
        () => {
          done("aborted");
        },
        { once: true },
      );
    }),
};

/** The tutor over memory ports and the provider-agnostic runtime for `APORIA_PROFILE`: real model calls. */
export function createRuntimeSessionDriver(env: Env): SessionDriver {
  const { runtime, profile } = runtimeFromEnv(env);
  return {
    name: `tutor(runtime:${profile})`,
    async runSession(session): Promise<readonly SessionEvent[]> {
      const sessionId = randomUUID();
      const threadId = randomUUID();
      const context = createMemoryContextStore();
      context.seed(EMPTY_THREAD(threadId));
      const tutor = createTutor({
        runtime,
        events: createMemoryEventLog(() => wallClock.now()),
        moments: createMemoryMomentStore(),
        graph: createMemoryGraphReader(),
        context,
        scheduler: createMemoryScheduler(),
        clock: wallClock,
        newId: randomUUID,
      });
      return (await createSessionDriver({ tutor, sessionId, threadId }).runSession(session)) as SessionEvent[];
    },
  };
}
