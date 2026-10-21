/** Lifecycle of an export bundle (security.data_exports.status). */
export type ExportStatus = "queued" | "running" | "ready" | "failed" | "expired";

/** One export bundle job as stored. The download token is never stored; only its sha256 hex digest is. */
export interface ExportRecord {
  readonly id: string;
  readonly ownerId: string;
  readonly status: ExportStatus;
  readonly jobId: string | null;
  readonly progress: number | null;
  readonly format: string;
  readonly requestedAt: Date;
  readonly completedAt: Date | null;
  readonly expiresAt: Date | null;
  readonly blobKey: string | null;
  readonly sizeBytes: number | null;
  readonly sha256: string | null;
  readonly tokenHash: string | null;
  readonly tokenExpiresAt: Date | null;
  readonly tokenUsedAt: Date | null;
}

/** A keyset position in the newest-first order (requestedAt, id); the timestamp has millisecond precision. */
export interface ExportPosition {
  readonly createdAt: Date;
  readonly id: string;
}

export interface CreateOpenExportInput {
  readonly ownerId: string;
  readonly id: string;
  readonly now: Date;
}

export interface ReadyExportInput {
  readonly blobKey: string;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly completedAt: Date;
  readonly expiresAt: Date;
}

export interface IssuedTokenInput {
  readonly tokenHash: string;
  readonly expiresAt: Date;
}

/**
 * Export bundle rows. Every call runs under the owner's RLS scope (app.user_id). The partial unique index allows one
 * open (queued or running) row per owner, so `createOpen` is the deduplication point.
 */
export interface ExportRepository {
  /** Inserts a queued row unless the owner already has an open one, which is returned with `created: false`. */
  createOpen(
    input: CreateOpenExportInput,
  ): Promise<{ readonly record: ExportRecord; readonly created: boolean }>;
  findById(ownerId: string, exportId: string): Promise<ExportRecord | undefined>;
  /** Up to `limit` of the owner's rows after `after`, newest first by (requestedAt, id); a null `after` starts at the newest. */
  listPage(
    ownerId: string,
    after: ExportPosition | null,
    limit: number,
  ): Promise<readonly ExportRecord[]>;
  attachJob(ownerId: string, exportId: string, jobId: string): Promise<void>;
  markRunning(ownerId: string, exportId: string): Promise<void>;
  markProgress(ownerId: string, exportId: string, progress: number): Promise<void>;
  markReady(ownerId: string, exportId: string, ready: ReadyExportInput): Promise<void>;
  markFailed(ownerId: string, exportId: string, completedAt: Date): Promise<void>;
  markExpired(ownerId: string, exportId: string): Promise<void>;
  /** Replaces the single valid token: a new digest, a new expiry, and no use recorded. */
  issueToken(ownerId: string, exportId: string, token: IssuedTokenInput): Promise<void>;
  /** Marks the token used if it matches, is unused, has not expired and the export is ready. Resolves true when marked. */
  consumeToken(ownerId: string, exportId: string, tokenHash: string, now: Date): Promise<boolean>;
}
