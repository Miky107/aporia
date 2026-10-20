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
  scaledTurnLimits,
} from "@aporia/tutor";
import { runtimeFromEnv, type Env } from "../../../executors/runtime/from-env";
import type { SessionDriver } from "../session-driver";

type Tenancy = NonNullable<Parameters<typeof createTutor>[0]["tenancy"]>;
type Privacy = Tenancy["privacy"];

const UNMETERED_BUDGET = { limitMicroUsd: null, spentMicroUsd: 0, reservedMicroUsd: 0 } as const;

/** Cloud tenancy routes the selected profile's lists; the privacy class is the one the profile's contract admits. */
export const driverTenancy = (privacy: Privacy): Tenancy => ({ mode: "cloud", privacy, budget: UNMETERED_BUDGET });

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
  const { runtime, profile, privacy, timeoutScale } = runtimeFromEnv(env);
  const limits = scaledTurnLimits(timeoutScale);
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
        tenancy: driverTenancy(privacy),
        limits,
      });
      return (await createSessionDriver({ tutor, sessionId, threadId, lang: session.lang }).runSession(session)) as SessionEvent[];
    },
  };
}
