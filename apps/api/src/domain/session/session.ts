export interface Session {
  readonly id: string;
  readonly threadId: string;
  readonly ownerId: string;
  readonly createdAt: Date;
  /** Null while the session is open. An ended session takes no new turns. */
  readonly endedAt: Date | null;
}

export interface NewSessionInput {
  readonly id: string;
  readonly threadId: string;
  readonly ownerId: string;
  readonly now: Date;
}

export function createSession(input: NewSessionInput): Session {
  return {
    id: input.id,
    threadId: input.threadId,
    ownerId: input.ownerId,
    createdAt: input.now,
    endedAt: null,
  };
}

export function endSession(session: Session, now: Date): Session {
  return { ...session, endedAt: now };
}
