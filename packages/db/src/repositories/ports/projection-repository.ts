export interface ProjectionCursorRecord {
  readonly projector: string;
  readonly version: number;
  readonly lastEventId: string | null;
  readonly updatedAt: Date;
}

export interface ProjectionRepository {
  cursor(learnerId: string): Promise<ProjectionCursorRecord | null>;
  // True when the stored cursor was written by an older projector version (rebuild() brings it current).
  isStale(learnerId: string): Promise<boolean>;
  // Replays the learner's whole event log through the current projector in one transaction.
  // Returns the number of events replayed. Idempotent: running it twice yields identical rows.
  rebuild(learnerId: string): Promise<number>;
}
