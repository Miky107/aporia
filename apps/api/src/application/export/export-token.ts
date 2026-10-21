import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** A download token lives five minutes, is single use, and is re-issued on each GET of a ready export. */
export const DOWNLOAD_TOKEN_TTL_MS = 5 * 60 * 1000;

const TOKEN_BYTES = 32;

/** 32 random bytes, base64url encoded. Only its sha256 hex digest is ever stored. */
export function newExportToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function digestToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Constant-time comparison of two hex digests. */
export function sameDigest(stored: string, presented: string): boolean {
  const left = Buffer.from(stored);
  const right = Buffer.from(presented);
  return left.length === right.length && timingSafeEqual(left, right);
}
