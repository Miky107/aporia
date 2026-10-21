import type { ChallengeModel, ChallengeStore } from "../../ports/challenges.js";
import type { ConceptNodes, ConceptReader } from "../../ports/concepts.js";
import type { CoverageReader } from "../../ports/curriculum.js";
import type { JobQueue } from "../../ports/jobs.js";
import type { LearnerEventLog } from "../../ports/learner-events.js";
import type { NotebookStore } from "../../ports/notebook.js";
import type { Logger } from "../../ports/observability.js";
import type {
  MomentReader,
  SessionRepository,
  ThreadRepository,
} from "../../ports/repositories.js";
import type { ReviewStore } from "../../ports/review.js";
import type { Clock, IdGenerator } from "../../ports/runtime.js";
import type { SessionEventStore } from "../../ports/session-events.js";

export const CHALLENGE_SYNC_JOB = "challenge.sync";
export const CHALLENGE_PREPARE_JOB = "challenge.prepare";

/** Everything the challenge jobs and the challenge service read and write. */
export interface ChallengeDeps {
  readonly challenges: ChallengeStore;
  readonly reviews: ReviewStore;
  readonly threads: ThreadRepository;
  readonly sessions: SessionRepository;
  readonly moments: MomentReader;
  readonly concepts: ConceptReader;
  /** The knowledge node of a track's concept, carried as knIds on its evidence. */
  readonly conceptNodes: ConceptNodes;
  readonly coverage: CoverageReader;
  /** Notebook projection and learner log, read for the person's own words of a worked moment. */
  readonly store: NotebookStore;
  readonly learnerEvents: LearnerEventLog;
  readonly events: SessionEventStore;
  readonly model: ChallengeModel;
  readonly jobs: JobQueue;
  /** Uuids: challenge ids are uuid columns in the db. */
  readonly ids: IdGenerator;
  readonly clock: Clock;
  readonly logger: Logger;
}

/** One sync per owner per UTC day; a kick-start on the same day joins the open job. */
export async function enqueueChallengeSync(
  jobs: JobQueue,
  ownerId: string,
  runAt: Date,
): Promise<void> {
  const day = runAt.toISOString().slice(0, 10);
  await jobs.enqueue(
    CHALLENGE_SYNC_JOB,
    ownerId,
    {},
    { runAt, dedupeKey: `${CHALLENGE_SYNC_JOB}:${ownerId}:${day}` },
  );
}

/** One open prepare per track and round, so a rerun of the sync joins the queued one. */
export async function enqueueChallengePrepare(
  jobs: JobQueue,
  ownerId: string,
  track: { readonly id: string; readonly history: readonly unknown[] },
): Promise<void> {
  await jobs.enqueue(
    CHALLENGE_PREPARE_JOB,
    ownerId,
    { challengeId: track.id },
    { dedupeKey: `${CHALLENGE_PREPARE_JOB}:${track.id}:${String(track.history.length)}` },
  );
}
