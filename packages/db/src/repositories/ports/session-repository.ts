// Sessions have no contract yet (SPEC-14 only). Shape follows interaction.sessions.
export interface Session {
  readonly id: string;
  readonly threadId: string;
  readonly learnerId: string;
  readonly projectId: string | null;
  readonly contractId: string | null;
  readonly mode: string;
  readonly autonomy: string | null;
  readonly startedAt: Date;
  readonly endedAt: Date | null;
  readonly summary: Record<string, unknown> | null;
}

export interface NewSession {
  readonly threadId: string;
  readonly projectId: string | null;
  readonly contractId: string | null;
  readonly mode: string;
  readonly autonomy: string | null;
}

export interface SessionRepository {
  // Fails when the thread is not visible to the learner (ADR-024: sessions belong to threads).
  start(learnerId: string, input: NewSession): Promise<Session>;
  findById(learnerId: string, sessionId: string): Promise<Session | null>;
  listByThread(learnerId: string, threadId: string): Promise<Session[]>;
  // Fails when the session is missing or already ended.
  end(learnerId: string, sessionId: string, summary: Record<string, unknown> | null): Promise<Session>;
}
