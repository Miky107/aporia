import type { AssessmentSink, ContextStore, GraphReader, MomentStore, Scheduler } from "@aporia/tutor";
import type { IdGenerator } from "./runtime.js";
import type { ConsentReader, MomentPinReader, MomentReader, SessionRepository, ThreadRepository, TurnRepository } from "./repositories.js";
import type { SessionEventStore } from "./session-events.js";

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
  readonly consents: ConsentReader;
  readonly events: SessionEventStore;
  readonly tutor: TutorStores;
  /** Ids of turns. The db adapter returns ULIDs because a turn id is the id of its `user.utterance` event. */
  readonly turnIds: IdGenerator;
  /** Erases every row of the learner (account scope). Resolves when the work is done. */
  eraseLearner(ownerId: string): Promise<void>;
  close(): Promise<void>;
}
