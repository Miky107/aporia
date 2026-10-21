import { createHash } from "node:crypto";

const SHORT_HASH_LENGTH = 16;

/** Hex-encoded SHA-256 of a UTF-8 string. */
export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

/** First 16 hex chars of sha256(value): a stable, non-reversible attribute for any identifier. */
export function shortHash(value: string): string {
  return sha256Hex(value).slice(0, SHORT_HASH_LENGTH);
}

/** Privacy-preserving session attribute: first 16 hex chars of sha256(sessionId). */
export function sessionHash(sessionId: string): string {
  return shortHash(sessionId);
}

/** Privacy-preserving turn attribute: first 16 hex chars of sha256(turnId). */
export function turnHash(turnId: string): string {
  return shortHash(turnId);
}

/** Stable key shared by every span of one turn. Its digest anchors the trace id. */
export function turnTraceKey(sessionId: string, turnEventId: string): string {
  return `${sessionId}:${turnEventId}`;
}
