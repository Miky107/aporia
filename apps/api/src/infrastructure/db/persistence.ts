import { createRepositories } from "@aporia/db";
import { createMemoryScheduler } from "@aporia/tutor";
import type { Persistence } from "../../ports/persistence.js";
import { createTurnRepository } from "../shared/turn-repository.js";
import { createLoggingAssessmentSink } from "../shared/assessment-sink.js";
import { createProfiledContextStore, createThreadProfiles } from "../shared/thread-profiles.js";
import { createDbEngineStore } from "./engine-store.js";
import { createDbConsentPolicy } from "./consent-policy.js";
import { createDbCoverageReader, createDbCurriculumStore } from "./curriculum-store.js";
import { createDirectory } from "./directory.js";
import { createEventStore } from "./event-store.js";
import { createGraphReader } from "./graph-reader.js";
import { createMomentIdMap } from "./moment-id-map.js";
import { createMomentPinReader, createMomentReader } from "./moment-reader.js";
import { createMomentStore } from "./moment-store.js";
import { createDbNotebookStore } from "./notebook-store.js";
import { createDbNotebookExporter } from "./notebook-exporter.js";
import { createDbLearnerEventLog } from "./learner-events.js";
import { createDbMomentPageReader } from "./moment-pages.js";
import { createDbReviewStore } from "./review-store.js";
import { createDbChallengeStore } from "./challenge-store.js";
import { createDbSlowLayerStore } from "./slow-layer-store.js";
import { createDbConceptNodes } from "./concept-reader.js";
import { createConceptLabelReader } from "../shared/concept-labels.js";
import { createDbConceptLinkStore } from "./concept-links.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import type { DbPersistenceOptions } from "./options.js";
import { createSessionRepository } from "./session-repository.js";
import { createThreadRepository } from "./thread-repository.js";
import { createUlidGenerator } from "./ulid.js";

/** Persistence on PostgreSQL through `@aporia/db` repositories (every call runs in its own RLS-scoped transaction). */
export function createDbPersistence(options: DbPersistenceOptions): Persistence {
  const { driver, clock, logger } = options;
  const repos = createRepositories(driver.orm, { cipher: options.cipher });
  const directory = createDirectory();
  const profiles = createThreadProfiles();
  const momentIds = createMomentIdMap();
  const ulid = createUlidGenerator(clock);
  const curriculum = createDbCurriculumStore(repos);
  const challenges = createDbChallengeStore({ repos, ids: momentIds });
  return {
    threads: createThreadRepository({ repos, directory, profiles }),
    curriculum,
    coverage: createDbCoverageReader(repos),
    sessions: createSessionRepository(repos, directory),
    turns: createTurnRepository(),
    moments: createMomentReader({ repos, directory, ids: momentIds }),
    pins: createMomentPinReader(repos, momentIds),
    notebook: createDbNotebookStore({ repos, ids: ulid }),
    reviews: createDbReviewStore({ repos, ids: momentIds, clock }),
    challenges,
    slowLayers: createDbSlowLayerStore({ repos, directory }),
    momentPages: createDbMomentPageReader({ repos, ids: momentIds }),
    learnerEvents: createDbLearnerEventLog(repos),
    concepts: createConceptLabelReader({ curriculum, challenges }),
    conceptNodes: createDbConceptNodes(repos),
    conceptLinks: createDbConceptLinkStore({ db: driver.orm, directory }),
    notebookExporter: createDbNotebookExporter(repos),
    consents: createDbConsentPolicy(driver.orm),
    events: createEventStore({ repos, directory, clock, eventIds: ulid, momentIds }),
    exports: repos.exports,
    tutor: {
      moments: createMomentStore({ repos, directory, ids: momentIds }),
      graph: createGraphReader({ db: driver.orm, directory, clock }),
      context: createProfiledContextStore(
        profiles,
        createDbEngineStore(repos, directory),
        (threadId, error) => {
          logger.warn({ threadId, error: String(error) }, "engine position was not saved");
        },
      ),
      scheduler: createMemoryScheduler(),
      assessments: createLoggingAssessmentSink(logger),
    },
    turnIds: ulid,
    reviewIds: uuidGenerator,
    linkIds: uuidGenerator,
    eraseLearner: async (ownerId) => {
      await repos.erasure.eraseLearnerOfAccount(ownerId);
    },
    eraseThread: (ownerId, threadId) => repos.erasure.eraseThreadRows(ownerId, threadId),
    close: () => driver.close(),
  };
}
