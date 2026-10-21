import type { KeysetPosition } from "../domain/cursor.js";

/** Lifecycle of an export bundle (security.data_exports.status). */
export type ExportStatus = "queued" | "running" | "ready" | "failed" | "expired";

/** One export bundle job as stored. The download token itself is never stored, only its sha256 hex digest. */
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

export interface ReadyExport {
  readonly blobKey: string;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly completedAt: Date;
  readonly expiresAt: Date;
}

export interface IssuedToken {
  readonly tokenHash: string;
  readonly expiresAt: Date;
}

/**
 * Export rows, always read and written for one owner. At most one open (queued or running) row per owner: `createOpen`
 * is the deduplication point. A foreign or missing id behaves like a missing row.
 */
export interface ExportRepository {
  /** Inserts a queued row unless the owner has an open one, which is returned with `created: false`. */
  createOpen(input: {
    readonly ownerId: string;
    readonly id: string;
    readonly now: Date;
  }): Promise<{ readonly record: ExportRecord; readonly created: boolean }>;
  findById(ownerId: string, exportId: string): Promise<ExportRecord | undefined>;
  /** Up to `limit` of the owner's rows after `after`, newest first by (requestedAt, id); a null `after` starts at the newest. */
  listPage(
    ownerId: string,
    after: KeysetPosition | null,
    limit: number,
  ): Promise<readonly ExportRecord[]>;
  attachJob(ownerId: string, exportId: string, jobId: string): Promise<void>;
  markRunning(ownerId: string, exportId: string): Promise<void>;
  markProgress(ownerId: string, exportId: string, progress: number): Promise<void>;
  markReady(ownerId: string, exportId: string, ready: ReadyExport): Promise<void>;
  markFailed(ownerId: string, exportId: string, completedAt: Date): Promise<void>;
  markExpired(ownerId: string, exportId: string): Promise<void>;
  /** Replaces the single valid token: new digest, new expiry, no use recorded. */
  issueToken(ownerId: string, exportId: string, token: IssuedToken): Promise<void>;
  /** Marks the token used when it matches, is unused, unexpired and the export is ready. Resolves true when marked. */
  consumeToken(ownerId: string, exportId: string, tokenHash: string, now: Date): Promise<boolean>;
}
