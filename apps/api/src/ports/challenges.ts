import type {
  ChallengeConceptNames,
  ChallengeDraft,
  ChallengeInterpretInput,
  ChallengeInterpretation,
  ChallengeNameInput,
  ChallengeReply,
  ChallengeReplyInput,
  ChallengeWriteInput,
} from "@aporia/core/generated";
import type { ChallengeTrack } from "../domain/challenge/challenge-track.js";

/**
 * Challenge tracks, one per (owner, concept key), scoped to the owner. "Prepared" means the track holds a current
 * problem; only prepared tracks are offered, counted as due, or reported as upcoming.
 */
export interface ChallengeStore {
  /** Stores the track unless the owner already has one for the concept key; returns the stored track either way. */
  ensure(track: ChallengeTrack): Promise<ChallengeTrack>;
  get(ownerId: string, id: string): Promise<ChallengeTrack | null>;
  /** Every track of the owner, earliest due first. */
  list(ownerId: string): Promise<readonly ChallengeTrack[]>;
  /** The prepared track with the earliest due time at or before `now`, or null. */
  nextDue(ownerId: string, now: Date): Promise<ChallengeTrack | null>;
  countDue(ownerId: string, now: Date): Promise<number>;
  /** Writes the schedule, the difficulty, the support, the current problem and the history of the track. */
  save(track: ChallengeTrack): Promise<void>;
  /** When the owner last attempted any challenge, or null. */
  lastAttemptAt(ownerId: string): Promise<Date | null>;
}

/** The typed tasks behind a challenge: naming worked concepts, writing it, interpreting an attempt, replying without a verdict. */
export interface ChallengeModel {
  nameConcepts(input: ChallengeNameInput): Promise<ChallengeConceptNames>;
  writeChallenge(input: ChallengeWriteInput): Promise<ChallengeDraft>;
  interpretChallenge(input: ChallengeInterpretInput): Promise<ChallengeInterpretation>;
  replyToChallenge(input: ChallengeReplyInput): Promise<ChallengeReply>;
}
