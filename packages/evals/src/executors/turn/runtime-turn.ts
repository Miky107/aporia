import { randomUUID } from "node:crypto";
import type { SessionEvent } from "@aporia/core/generated";
import {
  createMemoryContextStore,
  createMemoryEventLog,
  createMemoryGraphReader,
  createMemoryMomentStore,
  createMemoryScheduler,
  createTutor,
  EMPTY_THREAD,
} from "@aporia/tutor";
import type { EnvRuntime } from "../runtime/from-env";
import type { TurnRunner } from "./turn-runner";
import { utteranceOf } from "./utterance";
import { wallClock } from "./wall-clock";

const UNMETERED = { limitMicroUsd: null, spentMicroUsd: 0, reservedMicroUsd: 0 } as const;

/** The real tutor over memory ports and the profile's real model runtime. Each call gets a fresh session. */
export function createRuntimeTurnRunner({ runtime, privacy }: Pick<EnvRuntime, "runtime" | "privacy">): TurnRunner {
  return async (task, _output, signal) => {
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
      tenancy: { mode: "cloud", privacy, budget: UNMETERED },
    });
    const emitted: SessionEvent[] = [];
    const input = { sessionId: randomUUID(), threadId, turnId: `turn:${task.caseId}`, utterance: utteranceOf(task) };
    await tutor.runTurn(input, { emit: (event) => void emitted.push(event) }, signal);
    return emitted.map((event) => event.event as string);
  };
}
