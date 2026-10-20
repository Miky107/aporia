import { createRepositories } from "@aporia/db";
import { createMemoryScheduler } from "@aporia/tutor";
import type { Persistence } from "../../ports/persistence.js";
import { createTurnRepository } from "../shared/turn-repository.js";
import { createLoggingAssessmentSink } from "../shared/assessment-sink.js";
import { createProfiledContextStore, createThreadProfiles } from "../shared/thread-profiles.js";
import { createConsentReader } from "./consent-reader.js";
import { createDirectory } from "./directory.js";
import { createEventStore } from "./event-store.js";
import { createGraphReader } from "./graph-reader.js";
import { createMomentIdMap } from "./moment-id-map.js";
import { createMomentPinReader, createMomentReader } from "./moment-reader.js";
import { createMomentStore } from "./moment-store.js";
import type { DbPersistenceOptions } from "./options.js";
import { createSessionRepository } from "./session-repository.js";
import { createThreadRepository } from "./thread-repository.js";
import { createUlidGenerator } from "./ulid.js";

/** Persistence on PostgreSQL through `@aporia/db` repositories (every call runs in its own RLS-scoped transaction). */
export function createDbPersistence(options: DbPersistenceOptions): Persistence {
  const { client, clock, logger } = options;
  const repos = createRepositories(client.db, options.cipher === undefined ? {} : { cipher: options.cipher });
  const directory = createDirectory();
  const profiles = createThreadProfiles();
  const momentIds = createMomentIdMap();
  const ulid = createUlidGenerator(clock);
  return {
    threads: createThreadRepository({ repos, directory, profiles }),
    sessions: createSessionRepository(repos, directory),
    turns: createTurnRepository(),
    moments: createMomentReader({ repos, directory, ids: momentIds }),
    pins: createMomentPinReader(repos, momentIds),
    consents: createConsentReader(repos),
    events: createEventStore({ repos, directory, clock, eventIds: ulid, momentIds }),
    tutor: {
      moments: createMomentStore({ repos, directory, ids: momentIds }),
      graph: createGraphReader({ db: client.db, directory, clock }),
      context: createProfiledContextStore(profiles),
      scheduler: createMemoryScheduler(),
      assessments: createLoggingAssessmentSink(logger),
    },
    turnIds: ulid,
    eraseLearner: async (ownerId) => {
      await repos.erasure.eraseLearner(ownerId);
    },
    close: () => client.close(),
  };
}
