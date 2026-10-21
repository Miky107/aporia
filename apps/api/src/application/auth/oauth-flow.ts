// Pure helpers for the OAuth authorization-code flow (ADR-037 §6): PKCE, state/nonce, safe return paths and the
// signed transaction cookie payload. Only node:crypto is used; nothing here performs I/O.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { OAuthProviderName } from "../../ports/auth-store.js";

export const OAUTH_TRANSACTION_TTL_MS = 10 * 60 * 1000;

const SEAL_VERSION = "v1";
const OAUTH_PROVIDERS: readonly OAuthProviderName[] = ["google", "github"];
const TRANSACTION_TEXT_FIELDS = ["state", "nonce", "codeVerifier", "next"] as const;

export interface OAuthTransaction {
  readonly provider: OAuthProviderName;
  readonly state: string;
  readonly nonce: string;
  readonly codeVerifier: string;
  readonly next: string;
  readonly expiresAtMs: number;
}

export function pkceVerifier(): string {
  return randomBytes(32).toString("base64url");
}

export function pkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier, "utf8").digest("base64url");
}

/** Used for both `state` and `nonce`. */
export function randomState(): string {
  return randomBytes(32).toString("base64url");
}

export function sanitizeNext(next: string | undefined): string {
  return next !== undefined && isLocalPath(next) ? next : "/";
}

function isLocalPath(path: string): boolean {
  return (
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.includes("\\") &&
    !hasControlCharacter(path)
  );
}

function hasControlCharacter(text: string): boolean {
  return Array.from(text).some((char) => isControlCode(char.charCodeAt(0)));
}

function isControlCode(code: number): boolean {
  return code < 0x20 || (code >= 0x7f && code <= 0x9f);
}

export function sealTransaction(tx: OAuthTransaction, secret: string): string {
  const body = `${SEAL_VERSION}.${Buffer.from(JSON.stringify(tx), "utf8").toString("base64url")}`;
  return `${body}.${hmac(body, secret).toString("base64url")}`;
}

export function openTransaction(
  sealed: string | undefined,
  secret: string,
  nowMs: number,
): OAuthTransaction | undefined {
  const payload = verifiedPayload(sealed, secret);
  const value = payload === undefined ? undefined : parseJson(payload);
  if (!isOAuthTransaction(value) || nowMs >= value.expiresAtMs) return undefined;
  return value;
}

export function startTransaction(
  provider: OAuthProviderName,
  next: string | undefined,
  nowMs: number,
): { readonly transaction: OAuthTransaction; readonly codeChallenge: string } {
  const codeVerifier = pkceVerifier();
  return {
    transaction: {
      provider,
      state: randomState(),
      nonce: randomState(),
      codeVerifier,
      next: sanitizeNext(next),
      expiresAtMs: nowMs + OAUTH_TRANSACTION_TTL_MS,
    },
    codeChallenge: pkceChallenge(codeVerifier),
  };
}

function hmac(body: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(body, "utf8").digest();
}

/** Returns the base64url payload when the seal has the expected shape and a matching MAC. */
function verifiedPayload(sealed: string | undefined, secret: string): string | undefined {
  if (sealed === undefined) return undefined;
  const parts = sealed.split(".");
  if (parts.length !== 3) return undefined;
  const [version, payload = "", mac = ""] = parts;
  if (version !== SEAL_VERSION || !macMatches(`${version}.${payload}`, mac, secret))
    return undefined;
  return payload;
}

function macMatches(body: string, mac: string, secret: string): boolean {
  const expected = hmac(body, secret);
  const actual = Buffer.from(mac, "base64url");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function parseJson(payload: string): unknown {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return parsed;
  } catch {
    return undefined;
  }
}

function isOAuthTransaction(value: unknown): value is OAuthTransaction {
  if (!isRecord(value)) return false;
  return (
    isProviderName(value.provider) &&
    TRANSACTION_TEXT_FIELDS.every((field) => typeof value[field] === "string") &&
    typeof value.expiresAtMs === "number" &&
    Number.isFinite(value.expiresAtMs)
  );
}

function isProviderName(value: unknown): value is OAuthProviderName {
  return typeof value === "string" && OAUTH_PROVIDERS.some((provider) => provider === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
