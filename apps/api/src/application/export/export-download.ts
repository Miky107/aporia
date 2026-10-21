import type { BlobReadable } from "../../ports/blob-store.js";
import type { ExportRecord } from "../../ports/export-repository.js";
import { type ExpiryDeps, expireIfDue } from "./export-expiry.js";
import { digestToken, sameDigest } from "./export-token.js";

/**
 * What a download request resolves to. `missing` covers a foreign or unknown export, a wrong token, or an export that
 * has no bundle; `gone` covers an expired export, a used or expired token, or a bundle that was lost.
 */
export type DownloadOutcome =
  | { readonly kind: "ready"; readonly export: ExportRecord; readonly blob: BlobReadable }
  | { readonly kind: "gone" }
  | { readonly kind: "missing" };

const GONE: DownloadOutcome = { kind: "gone" };
const MISSING: DownloadOutcome = { kind: "missing" };

/**
 * Consumes the token and opens the bundle. The token is consumed atomically before the bytes are opened, so a token
 * streams at most once. The caller maps the outcome to HTTP (404 for missing, 410 for gone).
 */
export async function resolveDownload(
  deps: ExpiryDeps,
  ownerId: string,
  exportId: string,
  token: string,
): Promise<DownloadOutcome> {
  const record = await deps.exports.findById(ownerId, exportId);
  if (record === undefined) return MISSING;
  if (record.status === "expired") return GONE;
  if (record.status !== "ready") return MISSING;
  if (await expireIfDue(deps, record)) return GONE;
  const digest = digestToken(token);
  if (record.tokenHash === null || !sameDigest(record.tokenHash, digest)) return MISSING;
  if (!(await deps.exports.consumeToken(ownerId, exportId, digest, deps.clock.now()))) return GONE;
  return openBundle(deps, record);
}

async function openBundle(deps: ExpiryDeps, record: ExportRecord): Promise<DownloadOutcome> {
  const blob = record.blobKey === null ? undefined : await deps.blobs.open(record.blobKey);
  if (blob === undefined) {
    await deps.exports.markExpired(record.ownerId, record.id);
    return GONE;
  }
  return { kind: "ready", export: record, blob };
}
