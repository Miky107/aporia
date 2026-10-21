import { type KeysetPosition, rowsAfterNewestFirst } from "../../domain/cursor.js";
import { EXPORT_FORMAT } from "../../ports/export.js";
import type {
  ExportRecord,
  ExportRepository,
  IssuedToken,
  ReadyExport,
} from "../../ports/export-repository.js";

const OPEN_STATUSES = new Set<string>(["queued", "running"]);

const positionOfExport = (row: ExportRecord): KeysetPosition => ({
  createdAt: row.requestedAt,
  id: row.id,
});

type ExportRows = Map<string, ExportRecord>;

function ownedExport(
  rows: ExportRows,
  ownerId: string,
  exportId: string,
): ExportRecord | undefined {
  const row = rows.get(exportId);
  return row?.ownerId === ownerId ? row : undefined;
}

function patchExport(
  rows: ExportRows,
  ownerId: string,
  exportId: string,
  values: Partial<ExportRecord>,
): Promise<void> {
  const row = ownedExport(rows, ownerId, exportId);
  if (!row) return Promise.reject(new Error("export not found"));
  rows.set(exportId, { ...row, ...values });
  return Promise.resolve();
}

function consumeExportToken(
  rows: ExportRows,
  ownerId: string,
  exportId: string,
  token: { readonly tokenHash: string; readonly now: Date },
): boolean {
  const { tokenHash, now } = token;
  const row = ownedExport(rows, ownerId, exportId);
  if (!row || row.status !== "ready" || row.tokenHash !== tokenHash || row.tokenUsedAt !== null)
    return false;
  if (row.tokenExpiresAt === null || row.tokenExpiresAt.getTime() <= now.getTime()) return false;
  rows.set(exportId, { ...row, tokenUsedAt: now });
  return true;
}

function createOpenExport(
  rows: ExportRows,
  ownerId: string,
  id: string,
  now: Date,
): Promise<{ readonly record: ExportRecord; readonly created: boolean }> {
  const open = [...rows.values()].find(
    (row) => row.ownerId === ownerId && OPEN_STATUSES.has(row.status),
  );
  if (open) return Promise.resolve({ record: open, created: false });
  const record: ExportRecord = {
    id,
    ownerId,
    status: "queued",
    jobId: null,
    progress: null,
    format: EXPORT_FORMAT,
    requestedAt: now,
    completedAt: null,
    expiresAt: null,
    blobKey: null,
    sizeBytes: null,
    sha256: null,
    tokenHash: null,
    tokenExpiresAt: null,
    tokenUsedAt: null,
  };
  rows.set(id, record);
  return Promise.resolve({ record, created: true });
}

/**
 * Process-local export rows with the semantics of the PostgreSQL adapter: at most one open row per owner, a foreign id
 * behaves like a missing one, and a download token is consumed at most once. Rows are replaced, never mutated.
 */
export function createMemoryExportRepository(): ExportRepository {
  const rows: ExportRows = new Map<string, ExportRecord>();
  return {
    createOpen: ({ ownerId, id, now }) => createOpenExport(rows, ownerId, id, now),
    findById: (ownerId, exportId) => Promise.resolve(ownedExport(rows, ownerId, exportId)),
    listPage: (ownerId, after, limit) =>
      Promise.resolve(
        rowsAfterNewestFirst(
          [...rows.values()].filter((row) => row.ownerId === ownerId),
          after,
          limit,
          positionOfExport,
        ),
      ),
    attachJob: (ownerId, exportId, jobId) => patchExport(rows, ownerId, exportId, { jobId }),
    markRunning: (ownerId, exportId) =>
      patchExport(rows, ownerId, exportId, { status: "running", progress: 0 }),
    markProgress: (ownerId, exportId, progress) =>
      patchExport(rows, ownerId, exportId, { progress }),
    markReady: (ownerId, exportId, ready: ReadyExport) =>
      patchExport(rows, ownerId, exportId, { ...ready, status: "ready", progress: 1 }),
    markFailed: (ownerId, exportId, completedAt) =>
      patchExport(rows, ownerId, exportId, { status: "failed", completedAt }),
    markExpired: (ownerId, exportId) =>
      patchExport(rows, ownerId, exportId, {
        status: "expired",
        blobKey: null,
        tokenHash: null,
        tokenExpiresAt: null,
        tokenUsedAt: null,
      }),
    issueToken: (ownerId, exportId, token: IssuedToken) =>
      patchExport(rows, ownerId, exportId, {
        tokenHash: token.tokenHash,
        tokenExpiresAt: token.expiresAt,
        tokenUsedAt: null,
      }),
    consumeToken: (ownerId, exportId, tokenHash, now) =>
      Promise.resolve(consumeExportToken(rows, ownerId, exportId, { tokenHash, now })),
  };
}
