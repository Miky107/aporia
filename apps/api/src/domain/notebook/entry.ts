/**
 * What the notebook keeps from the event log. Pins and the learner's predictions and justifications are discovered;
 * questions and explanations are pending. Entries are never deleted: retiring one only sets closedBy, so replaying
 * an event cannot bring back what it already closed.
 */
export const ENTRY_KINDS = [
  "pin",
  "prediction",
  "justification",
  "question",
  "explanation",
] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export interface NotebookEntry {
  readonly kind: EntryKind;
  /** Event that created the entry. The pair (kind, sourceEventId) is the identity. */
  readonly sourceEventId: string;
  readonly sessionId: string;
  readonly threadId: string | null;
  /** When the source event was recorded. Explanations are paged oldest first by (createdAt, sourceEventId). */
  readonly createdAt: Date;
  readonly momentId: string | null;
  /** The learner's own words, or a pinned name. Empty for a pin without a name; the service fills it from the moment. */
  readonly text: string;
  /** Event that retired the entry: an unpin, or a later prediction or justification for a question. Null while open. */
  readonly closedBy: string | null;
}

export interface ProjectionState {
  readonly entries: readonly NotebookEntry[];
  /** Id of the last event read, skipped or not. Null before the first event. */
  readonly cursor: string | null;
}

export const EMPTY_PROJECTION: ProjectionState = { entries: [], cursor: null };
