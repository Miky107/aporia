import type { SessionEvent } from "@aporia/core/generated";
import type { EventLog } from "@aporia/tutor";

/** A persisted event the client never receives: user.utterance, moment.focus, moment.pin, assessment.recorded. */
export interface InternalEvent {
  readonly sessionId: string;
  /** Event id (ULID in the db). Defaults to a fresh one; the turn id doubles as the id of its utterance event. */
  readonly id?: string | undefined;
  readonly type: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

/**
 * The append-only event log of sessions. `append` (the tutor's `EventLog`) stamps `schemaVersion`, `seq` and `ts`;
 * `seq` is monotonic and gap-free per session and is the SSE `id`. Appends of one session are serialised.
 */
export interface SessionEventStore extends EventLog {
  /** Streamed events with `seq > afterSeq`, ascending, at most `limit` (keyset on `seq`, no offset). */
  after(sessionId: string, afterSeq: number, limit: number): Promise<readonly SessionEvent[]>;
  /** Persists an event that is not streamed. Projections (pins, graph) run from here in the db adapter. */
  record(event: InternalEvent): Promise<void>;
}
