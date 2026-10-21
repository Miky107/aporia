import type {
  ChallengeFrame,
  ChallengeKind,
  ChallengeSupport,
  ChallengeTrack,
} from "../../domain/challenge/challenge-track.js";
import { upNextKind, type UpNextKind } from "../../domain/challenge/interleave.js";
import type { JobWorker } from "../../ports/jobs.js";
import { stringField } from "../notebook-jobs.js";
import { attemptChallenge, type ChallengeAttemptReply } from "./attempt.js";
import {
  CHALLENGE_PREPARE_JOB,
  CHALLENGE_SYNC_JOB,
  type ChallengeDeps,
  enqueueChallengeSync,
} from "./deps.js";
import { prepareChallenge } from "./prepare.js";
import { syncChallenges } from "./sync.js";

/** A due challenge as the person sees it: the problem only. Criteria, the computed answer and the schedule stay here. */
export interface ChallengePrompt {
  readonly challengeId: string;
  readonly threadId: string;
  readonly conceptLabel: string;
  readonly kind: ChallengeKind;
  readonly frame: ChallengeFrame;
  readonly support: ChallengeSupport;
  readonly problem: string;
  readonly dueAt: Date;
}

export interface ChallengeService {
  /** The prepared challenge due first, or null. */
  next(ownerId: string, now: Date): Promise<ChallengePrompt | null>;
  /** Which kind the review page serves next when both recall and a challenge are due: the one answered less recently. */
  upNextKind(ownerId: string, now: Date, recallDue: boolean): Promise<UpNextKind | null>;
  attempt(
    ownerId: string,
    challengeId: string,
    answer: string,
    now: Date,
  ): Promise<ChallengeAttemptReply>;
  /** Due prepared challenges. Also queues today's sync, so a person who has worked a concept gets a challenge without waiting a day. */
  dueCount(ownerId: string, now: Date): Promise<number>;
}

function promptOf(track: ChallengeTrack): ChallengePrompt | null {
  const spec = track.current;
  if (spec === null) return null;
  return {
    challengeId: track.id,
    threadId: track.threadId,
    conceptLabel: track.conceptLabel,
    kind: spec.kind,
    frame: spec.frame,
    support: spec.support,
    problem: spec.problem,
    dueAt: track.dueAt,
  };
}

async function kickSync(deps: ChallengeDeps, ownerId: string, now: Date): Promise<void> {
  try {
    await enqueueChallengeSync(deps.jobs, ownerId, now);
  } catch (error: unknown) {
    deps.logger.warn({ ownerId, error: String(error) }, "challenge.sync.enqueue_failed");
  }
}

export function createChallengeService(deps: ChallengeDeps): ChallengeService {
  return {
    next: async (ownerId, now) => {
      const track = await deps.challenges.nextDue(ownerId, now);
      return track === null ? null : promptOf(track);
    },
    upNextKind: async (ownerId, now, recallDue) =>
      upNextKind({
        recallDue,
        challengeDue: (await deps.challenges.nextDue(ownerId, now)) !== null,
        lastRecallAt: await deps.reviews.lastAnsweredAt(ownerId),
        lastChallengeAt: await deps.challenges.lastAttemptAt(ownerId),
      }),
    attempt: (ownerId, challengeId, answer, now) =>
      attemptChallenge(deps, ownerId, { challengeId, answer, now }),
    dueCount: async (ownerId, now) => {
      await kickSync(deps, ownerId, now);
      return deps.challenges.countDue(ownerId, now);
    },
  };
}

/** challenge.sync opens and schedules tracks for every worked concept; challenge.prepare writes the next problem. */
export function registerChallengeJobs(worker: JobWorker, deps: ChallengeDeps): void {
  worker.register(CHALLENGE_SYNC_JOB, (job) => syncChallenges(deps, job.ownerId));
  worker.register(CHALLENGE_PREPARE_JOB, (job) =>
    prepareChallenge(deps, job.ownerId, stringField(job.payload, "challengeId")),
  );
}
