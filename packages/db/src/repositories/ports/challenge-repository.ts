export type ChallengeStage = "solve" | "transfer";
export type ChallengeSupport = "independent" | "stepped";

// One challenge track per (learner, concept). fsrsState, history and the spec are server-only: the API layer decides what
// to expose. spec is the decrypted JSON text of the prepared problem; null until the track is prepared.
export interface ChallengeTrack {
  readonly id: string;
  readonly threadId: string;
  readonly conceptKey: string;
  readonly conceptLabel: string;
  readonly momentId: string | null;
  readonly stage: ChallengeStage;
  readonly level: number;
  readonly support: ChallengeSupport;
  readonly fsrsState: Record<string, unknown>;
  readonly dueAt: Date;
  readonly spec: string | null;
  readonly lang: string | null;
  // Decrypted JSON text of the earlier problems the next one must differ from; kept across preparations.
  readonly previous: string | null;
  readonly history: readonly Record<string, unknown>[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface NewChallengeTrack {
  readonly id?: string;
  readonly threadId: string;
  readonly conceptKey: string;
  readonly conceptLabel: string;
  readonly momentId: string | null;
  readonly stage: ChallengeStage;
  readonly level: number;
  readonly support: ChallengeSupport;
  readonly fsrsState: Record<string, unknown>;
  readonly dueAt: Date;
}

// Full replacement of the mutable state. spec and lang are set together or both null.
export interface ChallengeTrackUpdate {
  readonly stage: ChallengeStage;
  readonly level: number;
  readonly support: ChallengeSupport;
  readonly fsrsState: Record<string, unknown>;
  readonly dueAt: Date;
  readonly spec: string | null;
  readonly lang: string | null;
  readonly previous: string | null;
  readonly history: readonly Record<string, unknown>[];
}

export interface ChallengeRepository {
  // Idempotent on (learner, concept key): a repeated or racing call returns the stored track unchanged.
  ensure(learnerId: string, track: NewChallengeTrack): Promise<ChallengeTrack>;
  get(learnerId: string, id: string): Promise<ChallengeTrack | null>;
  // All of the learner's tracks, earliest due first. Bounded by the number of concepts the learner worked on.
  list(learnerId: string): Promise<ChallengeTrack[]>;
  // Earliest prepared track with due_at <= now, or null.
  nextDue(learnerId: string, now: Date): Promise<ChallengeTrack | null>;
  // Number of prepared tracks with due_at <= now.
  countDue(learnerId: string, now: Date): Promise<number>;
  update(learnerId: string, id: string, update: ChallengeTrackUpdate): Promise<ChallengeTrack>;
  // Time of the learner's latest challenge attempt (the last history entry's "at"), or null.
  lastAttemptAt(learnerId: string): Promise<Date | null>;
}
