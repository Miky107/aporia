import { createMemoryGraphReader, createMemoryScheduler } from "@aporia/tutor";
import type { Persistence } from "../../ports/persistence.js";
import type { Logger } from "../../ports/observability.js";
import type { Clock, IdGenerator } from "../../ports/runtime.js";
import { createLoggingAssessmentSink } from "../shared/assessment-sink.js";
import { createProfiledContextStore, createThreadProfiles } from "../shared/thread-profiles.js";
import { createMemoryEventStore } from "./event-store.js";
import { createPinProjection } from "./pin-projection.js";
import { createMemoryTables } from "./tables.js";
import { createMomentPinReader, createMomentReader, createSessionRepository, createThreadRepository, createTutorMomentStore } from "./repositories.js";
import { createTurnRepository } from "../shared/turn-repository.js";

export interface MemoryPersistenceOptions {
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: Logger;
}

/** Process-local persistence (`APORIA_PERSISTENCE=memory`): same ports as the db backend, nothing survives a restart. */
export function createMemoryPersistence(options: MemoryPersistenceOptions): Persistence {
  const { clock, ids, logger } = options;
  const tables = createMemoryTables();
  const profiles = createThreadProfiles();
  const deps = { tables, clock, ids };
  return {
    threads: createThreadRepository(deps, profiles),
    sessions: createSessionRepository(deps),
    turns: createTurnRepository(),
    moments: createMomentReader(tables),
    pins: createMomentPinReader(tables),
    consents: { listActive: () => Promise.resolve([]) },
    events: createMemoryEventStore({ clock, onRecorded: createPinProjection(tables, clock) }),
    tutor: {
      moments: createTutorMomentStore(deps),
      graph: createMemoryGraphReader(),
      context: createProfiledContextStore(profiles),
      scheduler: createMemoryScheduler(),
      assessments: createLoggingAssessmentSink(logger),
    },
    turnIds: ids,
    eraseLearner: (ownerId) => {
      eraseOwner(tables, ownerId);
      return Promise.resolve();
    },
    close: () => Promise.resolve(),
  };
}

function eraseOwner(tables: ReturnType<typeof createMemoryTables>, ownerId: string): void {
  for (const thread of tables.threadsByOwner.get(ownerId) ?? []) {
    tables.threads.delete(thread.id);
    tables.momentsByThread.get(thread.id)?.forEach((moment) => tables.moments.delete(moment.id));
    tables.momentsByThread.delete(thread.id);
    tables.figCounters.delete(thread.id);
    tables.pins.delete(thread.id);
  }
  tables.threadsByOwner.delete(ownerId);
  for (const [id, session] of tables.sessions) if (session.ownerId === ownerId) tables.sessions.delete(id);
}
