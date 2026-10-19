// Events have no contract in contracts/schemas yet. Ids are ULIDs supplied by the caller.
export interface EventRecord {
  readonly id: string;
  readonly sessionId: string;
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
  append(learnerId: string, input: NewEvent): Promise<EventRecord | null>;
  // Ordered by id (ULIDs sort by creation time), matching the events(session_id, id) index.
  listBySession(learnerId: string, sessionId: string): Promise<EventRecord[]>;
}
