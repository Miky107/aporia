// Events have no contract in contracts/schemas yet. Ids are ULIDs supplied by the caller.
export interface EventRecord {
  readonly id: string;
  readonly learnerId: string;
  readonly sessionId: string;
  readonly threadId: string | null;
  readonly schemaVersion: number;
  readonly ts: Date;
  readonly type: string;
  readonly payload: Record<string, unknown>;
  readonly causationId: string | null;
}

export interface NewEvent {
  readonly id: string;
  readonly sessionId: string;
  readonly type: string;
  readonly payload: Record<string, unknown>;
  readonly causationId: string | null;
}

export interface EventRepository {
  // Append-only. Returns null when an event with the same id already exists (idempotent retry).
  // The history projector (src/projections) runs in the same transaction: the event and everything
  // derived from it commit together. A payload the projector cannot apply (for example a knId that does
  // not exist) fails the whole append, so no event is stored without its projection.
  append(learnerId: string, input: NewEvent): Promise<EventRecord | null>;
  // Ordered by id (ULIDs sort by creation time), matching the events(session_id, id) index.
  listBySession(learnerId: string, sessionId: string): Promise<EventRecord[]>;
  // The learner's events strictly after afterId in id order (null: from the first event). limit is capped at 200.
  listAfter(learnerId: string, afterId: string | null, limit: number): Promise<EventRecord[]>;
}
