import { type SQL, and, desc, eq, gt, sql } from "drizzle-orm";
import {
  type AporiaDriverDb,
  type ErasureRepository,
  type FieldCipher,
  createRepositories,
  erasures,
} from "@aporia/db";
import type { KeysetPosition } from "../../domain/cursor.js";
import type {
  ErasureRecord,
  ErasureScope,
  ErasureStatus,
  ErasureStore,
  InsertPendingOutcome,
  NewErasure,
  PurgeInput,
  PurgeOutcome,
} from "../../ports/erasure-store.js";

type ErasureRow = typeof erasures.$inferSelect;

// Keyset order is (requestedAt, id) newest first, truncated to milliseconds to match the cursor precision.
const requestedMillis = sql`date_trunc('milliseconds', ${erasures.requestedAt})`;

function afterPosition(after: KeysetPosition | null): SQL | undefined {
  if (after === null) return undefined;
  return sql`(${requestedMillis}, ${erasures.id}) < (${after.createdAt.toISOString()}::timestamptz, ${after.id}::uuid)`;
}

async function listErasurePage(
  db: AporiaDriverDb,
  userId: string,
  after: KeysetPosition | null,
  limit: number,
): Promise<ErasureRecord[]> {
  const rows = await db
    .select()
    .from(erasures)
    .where(and(eq(erasures.userId, userId), afterPosition(after)))
    .orderBy(desc(requestedMillis), desc(erasures.id))
    .limit(limit);
  return rows.map((row) => toRecord(row));
}

function toRecord(row: ErasureRow): ErasureRecord {
  return {
    id: row.id,
    scope: row.scope as ErasureScope,
    targetId: row.targetId,
    userId: row.userId,
    scopeHash: row.scopeHash,
    status: row.status as ErasureStatus,
    requestedAt: row.requestedAt,
    graceUntil: row.graceUntil,
    completedAt: row.completedAt,
  };
}

// Thread rows carry no export bundles and the learner's key stays, so there are no blob keys and nothing to shred.
async function purgeThreadScope(
  erasure: ErasureRepository,
  input: PurgeInput,
): Promise<PurgeOutcome> {
  if (input.targetId === null) return { status: "skipped" };
  const outcome = await erasure.purgeThread({
    erasureId: input.erasureId,
    userId: input.userId,
    threadId: input.targetId,
    scopeHash: input.scopeHash,
    now: input.now,
  });
  if (outcome.status === "skipped") return outcome;
  return { status: "completed", deleted: outcome.deleted, blobKeys: [], shredded: false };
}

async function insertPendingErasure(
  db: AporiaDriverDb,
  input: NewErasure,
): Promise<InsertPendingOutcome> {
  // The partial unique index (one pending account erasure per user) turns a second request into an empty result.
  const rows = await db
    .insert(erasures)
    .values({
      id: input.id,
      userId: input.userId,
      targetId: input.targetId,
      scope: input.scope,
      scopeHash: input.scopeHash,
      status: "pending",
      requestedAt: input.requestedAt,
      graceUntil: input.graceUntil,
    })
    .onConflictDoNothing({
      target: erasures.userId,
      where: sql`status = 'pending' AND scope = 'account'`,
    })
    .returning();
  const [row] = rows;
  return row === undefined ? { kind: "conflict" } : { kind: "inserted", record: toRecord(row) };
}

async function cancelPendingErasure(
  db: AporiaDriverDb,
  userId: string,
  erasureId: string,
  now: Date,
): Promise<ErasureRecord | undefined> {
  const rows = await db
    .update(erasures)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(erasures.id, erasureId),
        eq(erasures.userId, userId),
        eq(erasures.status, "pending"),
        gt(erasures.graceUntil, now),
      ),
    )
    .returning();
  const [row] = rows;
  return row === undefined ? undefined : toRecord(row);
}

/**
 * Tombstones in security.erasures (no RLS: every query names the owner). The purge delegates to the erasure repository:
 * the account purge runs in one transaction under the account's user and learner scopes, and the thread purge runs in
 * one transaction under the user scope (tombstone) and the learner scope (rows). Thread purges keep the learner's key.
 */
export function createDbErasureStore(db: AporiaDriverDb, cipher: FieldCipher): ErasureStore {
  const { erasure } = createRepositories(db, { cipher });
  return {
    insertPending: (input: NewErasure) => insertPendingErasure(db, input),

    find: async (userId, erasureId) => {
      const rows = await db
        .select()
        .from(erasures)
        .where(and(eq(erasures.id, erasureId), eq(erasures.userId, userId)));
      const [row] = rows;
      return row === undefined ? undefined : toRecord(row);
    },

    listPage: (userId, after, limit) => listErasurePage(db, userId, after, limit),

    cancelPending: (userId, erasureId, now) => cancelPendingErasure(db, userId, erasureId, now),

    discardPending: async (erasureId) => {
      await db
        .delete(erasures)
        .where(and(eq(erasures.id, erasureId), eq(erasures.status, "pending")));
    },

    purge: async (input) =>
      input.scope === "account" ? erasure.eraseAccount(input) : purgeThreadScope(erasure, input),

    hasPendingAccountErasure: async (userId) => {
      const rows = await db
        .select({ id: erasures.id })
        .from(erasures)
        .where(
          and(
            eq(erasures.userId, userId),
            eq(erasures.scope, "account"),
            eq(erasures.status, "pending"),
          ),
        )
        .limit(1);
      return rows.length > 0;
    },
  };
}
