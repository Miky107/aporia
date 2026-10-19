export interface Session {
  readonly id: string;
  readonly threadId: string;
  readonly ownerId: string;
  readonly createdAt: Date;
}

export interface NewSessionInput {
  readonly id: string;
  readonly threadId: string;
  readonly ownerId: string;
  readonly now: Date;
}

export function createSession(input: NewSessionInput): Session {
  return { id: input.id, threadId: input.threadId, ownerId: input.ownerId, createdAt: input.now };
}
