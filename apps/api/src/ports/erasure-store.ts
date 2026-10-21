import type { KeysetPosition } from "../domain/cursor.js";

/** Erasure tombstones (security.erasures) and the purge the erase.scope job runs (ADR-025). */

export const ERASURE_JOB_KIND = "erase.scope";

export type ErasureScope = "account" | "thread";
export type ErasureStatus = "pending" | "completed" | "cancelled";

/** Payload of the erase.scope job: the tombstone to run. The job's owner is the account the tombstone belongs to. */
export interface ErasureJobPayload {
  readonly erasureId: string;
}

/** One tombstone. `userId` and `targetId` are cleared when the erasure completes, so the audit row keeps no identifiers. */
export interface ErasureRecord {
  readonly id: string;
  readonly scope: ErasureScope;
  readonly targetId: string | null;
  readonly userId: string | null;
  readonly scopeHash: string;
  readonly status: ErasureStatus;
  readonly requestedAt: Date;
  readonly graceUntil: Date;
  readonly completedAt: Date | null;
}

export interface NewErasure {
  readonly id: string;
  readonly userId: string;
  readonly scope: ErasureScope;
  readonly targetId: string | null;
  readonly scopeHash: string;
  readonly requestedAt: Date;
  readonly graceUntil: Date;
}

/** `conflict` means the account already has a pending account erasure. */
export type InsertPendingOutcome =
  { readonly kind: "inserted"; readonly record: ErasureRecord } | { readonly kind: "conflict" };

export interface PurgeInput {
  readonly erasureId: string;
  readonly userId: string;
  readonly scope: ErasureScope;
  /** The thread of a thread-scope tombstone; null for account scope. */
  readonly targetId: string | null;
  readonly scopeHash: string;
  readonly now: Date;
}

/** `skipped`: the tombstone was not pending for this account, so nothing was touched. Counts only, never identifiers. */
export type PurgeOutcome =
  | { readonly status: "skipped" }
  | {
      readonly status: "completed";
      readonly deleted: Readonly<Record<string, number>>;
      readonly blobKeys: readonly string[];
      readonly shredded: boolean;
    };

export interface ErasureStore {
  insertPending(record: NewErasure): Promise<InsertPendingOutcome>;
  /** Owner-scoped lookup: another account's erasure is reported as absent. */
  find(userId: string, erasureId: string): Promise<ErasureRecord | undefined>;
  /**
   * Up to `limit` of the account's tombstones after `after`, newest first by (requestedAt, id). A completed erasure has
   * lost its owner, so it is not listed.
   */
  listPage(
    userId: string,
    after: KeysetPosition | null,
    limit: number,
  ): Promise<readonly ErasureRecord[]>;
  /** Moves a pending erasure to cancelled while its grace period holds. Undefined when that no longer holds. */
  cancelPending(userId: string, erasureId: string, now: Date): Promise<ErasureRecord | undefined>;
  /** Removes a pending tombstone whose job could not be queued, so the request can be retried. */
  discardPending(erasureId: string): Promise<void>;
  /** Runs the purge of the tombstone's scope (account or one thread) and tombstones the row where the adapter allows it. */
  purge(input: PurgeInput): Promise<PurgeOutcome>;
  /** True while the account has a pending account erasure. Used by ingest before it commits (ADR-042). */
  hasPendingAccountErasure(userId: string): Promise<boolean>;
}
