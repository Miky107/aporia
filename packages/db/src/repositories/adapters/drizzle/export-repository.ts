import { type SQL, and, desc, eq, inArray, isNull, gt, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import {
  dataExports,
  EXPORT_STATUSES,
  OPEN_EXPORT_STATUSES,
} from "../../../schema/security/privacy";
import { requireRow } from "../../_shared/rows";
import { type AporiaTx, withUserScope } from "../../_shared/scope";
import type {
  ExportPosition,
  ExportRecord,
  ExportRepository,
  ExportStatus,
} from "../../ports/export-repository";

type ExportRow = typeof dataExports.$inferSelect;

// Keyset order is (requestedAt, id) newest first, truncated to milliseconds to match the cursor precision.
const requestedMillis = sql`date_trunc('milliseconds', ${dataExports.requestedAt})`;

function afterPosition(after: ExportPosition | null): SQL | undefined {
  if (after === null) return undefined;
  return sql`(${requestedMillis}, ${dataExports.id}) < (${after.createdAt.toISOString()}::timestamptz, ${after.id}::uuid)`;
}

function toStatus(value: string): ExportStatus {
  const known = EXPORT_STATUSES.find((status) => status === value);
  if (known === undefined) throw new Error(`unknown export status in storage: ${value}`);
  return known;
}

export function toExportRecord(row: ExportRow): ExportRecord {
  return {
    id: row.id,
    ownerId: row.userId,
    status: toStatus(row.status),
    jobId: row.jobId,
    progress: row.progress,
    format: row.format,
    requestedAt: row.requestedAt,
    completedAt: row.completedAt,
    expiresAt: row.expiresAt,
    blobKey: row.blobKey,
    sizeBytes: row.sizeBytes,
    sha256: row.sha256,
    tokenHash: row.tokenHash,
    tokenExpiresAt: row.tokenExpiresAt,
    tokenUsedAt: row.tokenUsedAt,
  };
}

/** Partial update of one row, scoped to the owner. Missing or foreign rows raise EntityNotFoundError. */
function updateExport(
  db: AporiaDriverDb,
  ownerId: string,
  exportId: string,
  values: Partial<typeof dataExports.$inferInsert>,
): Promise<void> {
  return withUserScope(db, ownerId, async (tx) => {
    const rows = await tx
      .update(dataExports)
      .set(values)
      .where(and(eq(dataExports.id, exportId), eq(dataExports.userId, ownerId)))
      .returning({ id: dataExports.id });
    requireRow(rows, "export");
  });
}

async function findOpenRow(tx: AporiaTx, ownerId: string): Promise<ExportRow> {
  const rows = await tx
    .select()
    .from(dataExports)
    .where(
      and(eq(dataExports.userId, ownerId), inArray(dataExports.status, [...OPEN_EXPORT_STATUSES])),
    )
    .limit(1);
  return requireRow(rows, "open export");
}

type CreateOpenInput = Parameters<ExportRepository["createOpen"]>[0];

// Inserts the open export, or returns the one already open for this owner (partial unique index).
function createOpenExport(
  db: AporiaDriverDb,
  { ownerId, id, now }: CreateOpenInput,
): ReturnType<ExportRepository["createOpen"]> {
  return withUserScope(db, ownerId, async (tx) => {
    const inserted = await tx
      .insert(dataExports)
      .values({ id, userId: ownerId, status: "queued", requestedAt: now })
      .onConflictDoNothing({
        target: dataExports.userId,
        where: sql`${dataExports.status} in ('queued', 'running')`,
      })
      .returning();
    const created = inserted[0];
    if (created !== undefined) return { record: toExportRecord(created), created: true };
    return { record: toExportRecord(await findOpenRow(tx, ownerId)), created: false };
  });
}

// Single-use token: consumed only while the export is ready, unexpired and not yet used.
function consumeExportToken(
  db: AporiaDriverDb,
  input: { ownerId: string; exportId: string; tokenHash: string; now: Date },
): Promise<boolean> {
  const { ownerId, exportId, tokenHash, now } = input;
  return withUserScope(db, ownerId, async (tx) => {
    const rows = await tx
      .update(dataExports)
      .set({ tokenUsedAt: now })
      .where(
        and(
          eq(dataExports.id, exportId),
          eq(dataExports.userId, ownerId),
          eq(dataExports.status, "ready"),
          eq(dataExports.tokenHash, tokenHash),
          isNull(dataExports.tokenUsedAt),
          gt(dataExports.tokenExpiresAt, now),
        ),
      )
      .returning({ id: dataExports.id });
    return rows.length === 1;
  });
}

function listExportPage(
  db: AporiaDriverDb,
  ownerId: string,
  after: ExportPosition | null,
  limit: number,
): Promise<readonly ExportRecord[]> {
  return withUserScope(db, ownerId, async (tx) => {
    const rows = await tx
      .select()
      .from(dataExports)
      .where(and(eq(dataExports.userId, ownerId), afterPosition(after)))
      .orderBy(desc(requestedMillis), desc(dataExports.id))
      .limit(limit);
    return rows.map((row) => toExportRecord(row));
  });
}

export function createDrizzleExportRepository(db: AporiaDriverDb): ExportRepository {
  return {
    createOpen: (input) => createOpenExport(db, input),

    findById: (ownerId, exportId) =>
      withUserScope(db, ownerId, async (tx) => {
        const rows = await tx
          .select()
          .from(dataExports)
          .where(and(eq(dataExports.id, exportId), eq(dataExports.userId, ownerId)))
          .limit(1);
        const row = rows[0];
        return row === undefined ? undefined : toExportRecord(row);
      }),

    listPage: (ownerId, after, limit) => listExportPage(db, ownerId, after, limit),

    attachJob: (ownerId, exportId, jobId) => updateExport(db, ownerId, exportId, { jobId }),

    markRunning: (ownerId, exportId) => updateExport(db, ownerId, exportId, { status: "running" }),

    markProgress: (ownerId, exportId, progress) =>
      updateExport(db, ownerId, exportId, { progress }),

    markReady: (ownerId, exportId, ready) =>
      updateExport(db, ownerId, exportId, {
        status: "ready",
        progress: 1,
        blobKey: ready.blobKey,
        sizeBytes: ready.sizeBytes,
        sha256: ready.sha256,
        completedAt: ready.completedAt,
        expiresAt: ready.expiresAt,
      }),

    markFailed: (ownerId, exportId, completedAt) =>
      updateExport(db, ownerId, exportId, { status: "failed", completedAt }),

    markExpired: (ownerId, exportId) =>
      updateExport(db, ownerId, exportId, {
        status: "expired",
        blobKey: null,
        tokenHash: null,
        tokenExpiresAt: null,
        tokenUsedAt: null,
      }),

    issueToken: (ownerId, exportId, token) =>
      updateExport(db, ownerId, exportId, {
        tokenHash: token.tokenHash,
        tokenExpiresAt: token.expiresAt,
        tokenUsedAt: null,
      }),

    consumeToken: (ownerId, exportId, tokenHash, now) =>
      consumeExportToken(db, { ownerId, exportId, tokenHash, now }),
  };
}
