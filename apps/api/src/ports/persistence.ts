import type {
  AssessmentSink,
  ContextStore,
  GraphReader,
  MomentStore,
  Scheduler,
} from "@aporia/tutor";
import type { IdGenerator } from "./runtime.js";
import type { ConsentPolicy } from "./consent.js";
import type { ExportRepository } from "./export-repository.js";
import type {
  MomentPinReader,
  MomentReader,
  SessionRepository,
  ThreadRepository,
  TurnRepository,
} from "./repositories.js";
import type { SessionEventStore } from "./session-events.js";
import type { ConceptNodes, ConceptReader } from "./concepts.js";
import type { ConceptLinkStore } from "./concept-links.js";
import type { CoverageReader, CurriculumStore } from "./curriculum.js";
import type { LearnerEventLog } from "./learner-events.js";
import type { MomentPageReader } from "./moment-pages.js";
import type { NotebookExporter } from "./notebook-exporter.js";
import type { NotebookStore } from "./notebook.js";
import type { ReviewStore } from "./review.js";
import type { ChallengeStore } from "./challenges.js";
import type { SlowLayerStore } from "./slow-layers.js";

/** What the tutor reads and writes. Memory and db backends fill the same shape. */
export interface TutorStores {
  readonly moments: MomentStore;
  readonly graph: GraphReader;
  readonly context: ContextStore;
  readonly scheduler: Scheduler;
  readonly assessments: AssessmentSink;
}

/** The whole storage side of the api, behind one seam. Chosen by `APORIA_PERSISTENCE`. */
export interface Persistence {
  readonly threads: ThreadRepository;
  readonly sessions: SessionRepository;
  readonly turns: TurnRepository;
  readonly moments: MomentReader;
  readonly pins: MomentPinReader;
  /** Per-learner notebook state: the event projection, utterance texts and thread summaries. */
  readonly notebook: NotebookStore;
  /** Review items and their answers. */
  readonly reviews: ReviewStore;
  /** Challenge tracks: one per worked concept, with its schedule, difficulty, support and current problem. */
  readonly challenges: ChallengeStore;
  /** Slow-layer code by sandbox ref (ADR-029), saved by the tutor after a catalog gap. */
  readonly slowLayers: SlowLayerStore;
  /** Moments paged newest first, with their creation time. */
  readonly momentPages: MomentPageReader;
  /** Learner-wide event log, read in id order by the notebook projection and the summary job. */
  readonly learnerEvents: LearnerEventLog;
  /** Real concept labels: of a moment, and of a concept key in a thread. */
  readonly concepts: ConceptReader;
  /** Knowledge nodes of worked concepts, so evidence carries knIds into mastery and the outcome metrics. */
  readonly conceptNodes: ConceptNodes;
  /** Concept links and the concept reads of the suggestion step (ADR-036). Every call is scoped to one owner. */
  readonly conceptLinks: ConceptLinkStore;
  /** Immutable curriculum versions per thread (ADR-036 decision 7). Every call is scoped to one owner. */
  readonly curriculum: CurriculumStore;
  /** Coverage marks per thread, read by the coverage route (ADR-036 decision 6). */
  readonly coverage: CoverageReader;
  /** Notebook section of a data export. */
  readonly notebookExporter: NotebookExporter;
  /** Consent events and the grants they imply. Append-only; the memory and db backends share this port. */
  readonly consents: ConsentPolicy;
  readonly events: SessionEventStore;
  /** Export bundle rows (aporia-export/v1). Every call is scoped to one owner. */
  readonly exports: ExportRepository;
  readonly tutor: TutorStores;
  /** Ids of turns. The db adapter returns ULIDs because a turn id is the id of its `user.utterance` event. */
  readonly turnIds: IdGenerator;
  /** Ids of review items and their answers. Uuids, because the db columns are uuid. */
  readonly reviewIds: IdGenerator;
  /** Ids of concept links. Uuids, because the db column is uuid. */
  readonly linkIds: IdGenerator;
  /** Erases every row of the learner (account scope). Resolves when the work is done. */
  eraseLearner(ownerId: string): Promise<void>;
  /** Erases one thread of the owner and its dependent rows (thread scope). Resolves with counts per table, never identifiers. */
  eraseThread(ownerId: string, threadId: string): Promise<Readonly<Record<string, number>>>;
  close(): Promise<void>;
}
