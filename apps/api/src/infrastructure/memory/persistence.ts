import { createMemoryGraphReader, createMemoryScheduler } from "@aporia/tutor";
import type { Persistence } from "../../ports/persistence.js";
import type { Logger } from "../../ports/observability.js";
import type { Clock, IdGenerator } from "../../ports/runtime.js";
import { createLoggingAssessmentSink } from "../shared/assessment-sink.js";
import { createMemoryEngineStore } from "../shared/engine-store.js";
import { createProfiledContextStore, createThreadProfiles } from "../shared/thread-profiles.js";
import { createMemoryConsentPolicy } from "./consent-policy.js";
import { createMemoryCoverageReader, createMemoryCurriculumStore } from "./curriculum-store.js";
import { createMemoryConceptNodes, createMemoryConceptReader } from "./concept-reader.js";
import { createMemoryConceptLinkStore } from "./concept-links.js";
import { createCoverageProjection } from "./coverage-projection.js";
import { eraseMemoryThread } from "./erase-thread.js";
import { createMemoryEventStore } from "./event-store.js";
import { createMemoryExportRepository } from "./export-repository.js";
import { createLearnerEventRecorder, createMemoryLearnerEventLog } from "./learner-events.js";
import { createMemoryMomentPageReader } from "./moment-pages.js";
import { createMemoryNotebookExporter } from "./notebook-exporter.js";
import { createMemoryNotebookStore } from "./notebook-store.js";
import { createMemoryReviewStore } from "./review-store.js";
import { createMemoryChallengeStore } from "./challenge-store.js";
import { createMemorySlowLayerStore } from "./slow-layer-store.js";
import { createPinProjection } from "./pin-projection.js";
import { createMemoryTables } from "./tables.js";
import {
  createMomentPinReader,
  createMomentReader,
  createSessionRepository,
  createThreadRepository,
  createTutorMomentStore,
} from "./repositories.js";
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
  const curriculum = createMemoryCurriculumStore({ clock, ids });
  const challenges = createMemoryChallengeStore(tables);
  return {
    threads: createThreadRepository(deps, profiles),
    curriculum,
    coverage: createMemoryCoverageReader(tables),
    sessions: createSessionRepository(deps),
    turns: createTurnRepository(),
    moments: createMomentReader(tables),
    pins: createMomentPinReader(tables),
    consents: createMemoryConsentPolicy(clock),
    notebook: createMemoryNotebookStore(tables),
    reviews: createMemoryReviewStore(tables),
    challenges,
    slowLayers: createMemorySlowLayerStore(tables),
    momentPages: createMemoryMomentPageReader(tables),
    learnerEvents: createMemoryLearnerEventLog(tables),
    concepts: createMemoryConceptReader(tables, { curriculum, challenges }),
    conceptNodes: createMemoryConceptNodes(),
    conceptLinks: createMemoryConceptLinkStore(tables),
    notebookExporter: createMemoryNotebookExporter(tables),
    events: createMemoryEventStore({
      clock,
      ids,
      onRecorded: createPinProjection(tables, clock),
      onStored: createLearnerEventRecorder(tables),
      onCoverage: createCoverageProjection(tables),
    }),
    exports: createMemoryExportRepository(),
    tutor: {
      moments: createTutorMomentStore(deps),
      graph: createMemoryGraphReader(),
      context: createProfiledContextStore(profiles, createMemoryEngineStore()),
      scheduler: createMemoryScheduler(),
      assessments: createLoggingAssessmentSink(logger),
    },
    turnIds: ids,
    reviewIds: ids,
    linkIds: ids,
    eraseLearner: (ownerId) => {
      eraseOwner(tables, ownerId);
      curriculum.eraseOwner(ownerId);
      return Promise.resolve();
    },
    eraseThread: (ownerId, threadId) => {
      const deleted = eraseMemoryThread(tables, ownerId, threadId);
      deleted["learner.thread_curriculum_versions"] = curriculum.eraseThread(ownerId, threadId);
      return Promise.resolve(deleted);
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
  for (const [id, session] of tables.sessions)
    if (session.ownerId === ownerId) tables.sessions.delete(id);
  eraseNotebook(tables, ownerId);
}

/** Notebook, utterance texts, summaries, reviews, the learner event log and concept links of the owner. */
function eraseNotebook(tables: ReturnType<typeof createMemoryTables>, ownerId: string): void {
  tables.notebooks.delete(ownerId);
  tables.utterances.delete(ownerId);
  tables.summaries.delete(ownerId);
  tables.learnerEvents.delete(ownerId);
  tables.concepts.delete(ownerId);
  tables.coverage.delete(ownerId);
  tables.conceptGraph.links.delete(ownerId);
  tables.conceptGraph.concepts.delete(ownerId);
  for (const item of [...tables.reviewItems.values()]) {
    if (item.ownerId !== ownerId) continue;
    tables.reviewItems.delete(item.id);
    tables.reviewAnswers.delete(item.id);
  }
  for (const track of [...tables.challenges.values()]) {
    if (track.ownerId === ownerId) tables.challenges.delete(track.id);
  }
  for (const [ref, row] of [...tables.slowLayers]) {
    if (row.layer.ownerId === ownerId) tables.slowLayers.delete(ref);
  }
}
