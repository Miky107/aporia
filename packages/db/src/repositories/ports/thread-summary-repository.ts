// One summary per thread, the text that thread search matches. Stored as plaintext on purpose (see the schema).
export interface ThreadSummary {
  readonly threadId: string;
  readonly text: string;
  readonly lang: string;
  // Event ids the summary was built from, newest last. At most 200 entries.
  readonly sourceEventIds: readonly string[];
  // The newest event id the summary has absorbed (ULID).
  readonly lastEventId: string;
  readonly updatedAt: Date;
}

export type NewThreadSummary = Omit<ThreadSummary, "updatedAt">;

export interface ThreadSummaryRepository {
  // Null when the thread has no summary yet, or when RLS hides the thread from the learner.
  getThreadSummary(learnerId: string, threadId: string): Promise<ThreadSummary | null>;
  // Idempotent per thread: a repeated call replaces the summary and bumps updatedAt. Fails for a thread the learner
  // cannot see.
  upsertThreadSummary(learnerId: string, summary: NewThreadSummary): Promise<ThreadSummary>;
}
