import type { NOTEBOOK_KINDS } from "../../schema/interaction/notebook_entries";
import type { Page, PageRequest } from "./pagination";

export type NotebookKind = (typeof NOTEBOOK_KINDS)[number];

/** A notebook entry as the repository hands it out. `text` is decrypted; the adapter seals it at rest. */
export interface NotebookEntryRecord {
  readonly id: string;
  readonly kind: NotebookKind;
  /** Event that created the entry. The pair (kind, sourceEventId) is the identity. */
  readonly sourceEventId: string;
  readonly threadId: string;
  readonly sessionId: string | null;
  readonly momentId: string | null;
  readonly text: string;
  /** Event that retired the entry. Null while the entry is open. */
  readonly resolvedByEventId: string | null;
  readonly createdAt: Date;
}

/** Projection of the event log into notebook entries, owned by the learner. Every call is learner-scoped. */
export interface NotebookRepository {
  /** Every entry of the learner, open and closed, oldest first by (createdAt, id). */
  listEntries(learnerId: string): Promise<readonly NotebookEntryRecord[]>;
  /**
   * One keyset page of the learner's entries in the listEntries order (createdAt, id). Pass nextCursor back as the
   * cursor to read the next page. The id is the entry's own ULID: (kind, sourceEventId) can tie on createdAt, so it
   * cannot serve as the tie breaker.
   */
  listEntriesPage(learnerId: string, request: PageRequest): Promise<Page<NotebookEntryRecord>>;
  /**
   * Inserts entries. An entry whose (kind, sourceEventId) is already stored keeps its id and text. Its
   * resolvedByEventId is only set, never cleared, so retiring an entry cannot bring it back.
   */
  upsertEntries(learnerId: string, entries: readonly NotebookEntryRecord[]): Promise<void>;
  /** Id of the last event the projector absorbed, or null before its first batch. */
  getCursor(learnerId: string): Promise<string | null>;
  setCursor(learnerId: string, lastEventId: string | null): Promise<void>;
  /** Text of the user.utterance events among `ids`, keyed by event id. Ids that are not utterances are left out. */
  utterancesById(learnerId: string, ids: readonly string[]): Promise<ReadonlyMap<string, string>>;
}
