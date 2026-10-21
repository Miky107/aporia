import type { BlobStore } from "../../ports/blob-store.js";
import type { ExportRecord, ExportRepository } from "../../ports/export-repository.js";
import type { Clock } from "../../ports/runtime.js";

export interface ExpiryDeps {
  readonly exports: ExportRepository;
  readonly blobs: BlobStore;
  readonly clock: Clock;
}

/**
 * Expires a ready export whose bundle is past its lifetime: deletes the object and clears the token. No timer runs;
 * expiry happens when the export is next read. Resolves true when the export was expired by this call.
 */
export async function expireIfDue(deps: ExpiryDeps, record: ExportRecord): Promise<boolean> {
  if (record.status !== "ready" || record.expiresAt === null) return false;
  if (record.expiresAt.getTime() > deps.clock.now().getTime()) return false;
  if (record.blobKey !== null) await deps.blobs.delete(record.blobKey);
  await deps.exports.markExpired(record.ownerId, record.id);
  return true;
}
