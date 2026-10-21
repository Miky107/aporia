import { type KeysetPosition, rowsAfterNewestFirst } from "../../domain/cursor.js";
import type { AuthStore } from "../../ports/auth-store.js";
import type {
  ErasureRecord,
  ErasureStore,
  InsertPendingOutcome,
  NewErasure,
  PurgeInput,
  PurgeOutcome,
} from "../../ports/erasure-store.js";
import type { Persistence } from "../../ports/persistence.js";

const positionOfErasure = (row: ErasureRecord): KeysetPosition => ({
  createdAt: row.requestedAt,
  id: row.id,
});

export interface MemoryErasureDeps {
  readonly persistence: Pick<Persistence, "eraseLearner" | "eraseThread">;
  readonly auth: Pick<AuthStore, "eraseAccount">;
}

const hasPendingAccount = (rows: Map<string, ErasureRecord>, userId: string): boolean =>
  [...rows.values()].some(
    (row) => row.userId === userId && row.scope === "account" && row.status === "pending",
  );

function insertPendingRow(
  rows: Map<string, ErasureRecord>,
  input: NewErasure,
): Promise<InsertPendingOutcome> {
  if (input.scope === "account" && hasPendingAccount(rows, input.userId))
    return Promise.resolve({ kind: "conflict" });
  const record: ErasureRecord = {
    id: input.id,
    scope: input.scope,
    targetId: input.targetId,
    userId: input.userId,
    scopeHash: input.scopeHash,
    status: "pending",
    requestedAt: input.requestedAt,
    graceUntil: input.graceUntil,
    completedAt: null,
  };
  rows.set(input.id, record);
  return Promise.resolve({ kind: "inserted", record });
}

function cancelPendingRow(
  rows: Map<string, ErasureRecord>,
  userId: string,
  erasureId: string,
  now: Date,
): Promise<ErasureRecord | undefined> {
  const row = rows.get(erasureId);
  if (
    row?.userId !== userId ||
    row.status !== "pending" ||
    row.graceUntil.getTime() <= now.getTime()
  ) {
    return Promise.resolve(undefined);
  }
  const cancelled: ErasureRecord = { ...row, status: "cancelled" };
  rows.set(erasureId, cancelled);
  return Promise.resolve(cancelled);
}

async function purgeRow(
  deps: MemoryErasureDeps,
  rows: Map<string, ErasureRecord>,
  input: PurgeInput,
): Promise<PurgeOutcome> {
  const row = rows.get(input.erasureId);
  if (row?.userId !== input.userId || row.scope !== input.scope || row.status !== "pending")
    return { status: "skipped" };
  let deleted: Readonly<Record<string, number>> = {};
  if (input.scope === "account") {
    await deps.persistence.eraseLearner(input.userId);
    await deps.auth.eraseAccount(input.userId);
  } else {
    if (input.targetId === null || row.targetId !== input.targetId) return { status: "skipped" };
    deleted = await deps.persistence.eraseThread(input.userId, input.targetId);
  }
  rows.set(input.erasureId, {
    ...row,
    userId: null,
    targetId: null,
    status: "completed",
    completedAt: input.now,
  });
  return { status: "completed", deleted, blobKeys: [], shredded: false };
}

/**
 * Process-local tombstones. The account purge calls the persistence and auth stores one after the other, so it is not
 * atomic: a failure between the two leaves the tombstone pending and the job's rerun finishes both (each call is
 * idempotent). A thread purge calls the persistence store only. Export bundles are not listed per owner in memory, so
 * the purge reports no blob keys.
 */
export function createMemoryErasureStore(deps: MemoryErasureDeps): ErasureStore {
  const rows = new Map<string, ErasureRecord>();

  return {
    insertPending: (input: NewErasure): Promise<InsertPendingOutcome> =>
      insertPendingRow(rows, input),

    find: (userId, erasureId) => {
      const row = rows.get(erasureId);
      return Promise.resolve(row?.userId === userId ? row : undefined);
    },

    listPage: (userId, after, limit) =>
      Promise.resolve(
        rowsAfterNewestFirst(
          [...rows.values()].filter((row) => row.userId === userId),
          after,
          limit,
          positionOfErasure,
        ),
      ),

    cancelPending: (userId, erasureId, now) => cancelPendingRow(rows, userId, erasureId, now),

    discardPending: (erasureId) => {
      if (rows.get(erasureId)?.status === "pending") rows.delete(erasureId);
      return Promise.resolve();
    },

    purge: (input: PurgeInput): Promise<PurgeOutcome> => purgeRow(deps, rows, input),

    hasPendingAccountErasure: (userId) => Promise.resolve(hasPendingAccount(rows, userId)),
  };
}
