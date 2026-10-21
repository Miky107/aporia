import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Opaque tokens (ADR-037 section 1). Only the SHA-256 of a token is ever persisted.
export const SESSION_TOKEN_PREFIX = "aps_";
export const PERSONAL_TOKEN_PREFIX = "apt_";

const SECRET_BYTES = 32;
const BODY_PATTERN = /^[A-Za-z0-9_-]{43}$/u;

export interface IssuedToken {
  readonly token: string;
  readonly hash: Uint8Array;
}

export function hashToken(token: string): Uint8Array {
  return createHash("sha256").update(token, "utf8").digest();
}

function randomBody(): string {
  return randomBytes(SECRET_BYTES).toString("base64url");
}

function withHash(token: string): IssuedToken {
  return { token, hash: hashToken(token) };
}

export function issueToken(
  prefix: typeof SESSION_TOKEN_PREFIX | typeof PERSONAL_TOKEN_PREFIX,
): IssuedToken {
  return withHash(`${prefix}${randomBody()}`);
}

export function issueOneTimeSecret(): IssuedToken {
  return withHash(randomBody());
}

/** Returns the raw value only when it has the expected prefix and a well-formed 43-character body. */
export function readPrefixedToken(raw: string | undefined, prefix: string): string | undefined {
  if (raw === undefined || !raw.startsWith(prefix)) return undefined;
  return BODY_PATTERN.test(raw.slice(prefix.length)) ? raw : undefined;
}

/** Constant-time comparison. Hashing both sides first makes the lengths irrelevant to the timing. */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(hashToken(a), hashToken(b));
}

/** Keyed fingerprint for values such as IP addresses, so the raw value is never stored. */
export function fingerprint(secret: string, value: string): Uint8Array {
  return createHmac("sha256", secret).update(value, "utf8").digest();
}
