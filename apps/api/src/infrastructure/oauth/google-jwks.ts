// Google ID token signature verification (OpenID Connect Core 3.1.3.7). Aporia verifies the RS256 signature even though
// the token arrives over TLS from the token endpoint, so trust does not depend on the transport. Keys come from Google's
// JWKS and stay in memory for the Cache-Control max-age (one hour when the header is absent). An unknown kid refetches
// the set at most once per cooldown, so no caller can force a fetch per request.
import { OAuthExchangeError } from "../../ports/oauth.js";

export type JwtClaims = Record<string, unknown>;

export interface GoogleKeySource {
  /** The RSA public key published under `kid`, or undefined when Google does not publish it. */
  keyFor(kid: string): Promise<CryptoKey | undefined>;
}

interface KeySnapshot {
  readonly keys: ReadonlyMap<string, CryptoKey>;
  readonly fetchedAtMs: number;
  readonly expiresAtMs: number;
}

interface RsaSigningKey {
  readonly kid: string;
  readonly n: string;
  readonly e: string;
}

interface CompactJwt {
  readonly signingInput: Uint8Array<ArrayBuffer>;
  readonly kid: string;
  readonly claims: JwtClaims;
  readonly signature: Uint8Array<ArrayBuffer>;
}

export const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const DEFAULT_MAX_AGE_MS = 60 * 60 * 1000;
const UNKNOWN_KID_COOLDOWN_MS = 60 * 1000;
const RSA_ALGORITHM = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const;
const BASE64URL = /^[A-Za-z0-9_-]+$/u;
const MAX_AGE = /(?:^|,)\s*max-age=(\d+)/iu;

/** Keys are cached per client. Concurrent callers share one in-flight fetch. */
export function createGoogleKeySource(
  fetchImpl: typeof fetch,
  nowMs: () => number,
): GoogleKeySource {
  let snapshot: KeySnapshot | undefined;
  let inFlight: Promise<KeySnapshot> | undefined;

  const refresh = (): Promise<KeySnapshot> => {
    inFlight ??= fetchKeySnapshot(fetchImpl, nowMs)
      .then((fresh) => {
        snapshot = fresh;
        return fresh;
      })
      .finally(() => {
        inFlight = undefined;
      });
    return inFlight;
  };

  const current = (): Promise<KeySnapshot> =>
    snapshot !== undefined && nowMs() < snapshot.expiresAtMs
      ? Promise.resolve(snapshot)
      : refresh();

  return {
    keyFor: async (kid) => {
      const known = await current();
      const key = known.keys.get(kid);
      if (key !== undefined || nowMs() - known.fetchedAtMs < UNKNOWN_KID_COOLDOWN_MS) return key;
      return (await refresh()).keys.get(kid);
    },
  };
}

/** Returns the claims of a compact RS256 token whose signature verifies. Claim checks belong to the caller. */
export async function verifyIdToken(idToken: string, keys: GoogleKeySource): Promise<JwtClaims> {
  const jwt = parseCompact(idToken);
  const key = await keys.keyFor(jwt.kid);
  if (key === undefined) throw invalidToken();
  const valid = await crypto.subtle.verify(RSA_ALGORITHM, key, jwt.signature, jwt.signingInput);
  if (!valid) throw invalidToken();
  return jwt.claims;
}

function invalidToken(): OAuthExchangeError {
  return new OAuthExchangeError("invalid-id-token");
}

function parseCompact(token: string): CompactJwt {
  const segments = token.split(".");
  if (segments.length !== 3) throw invalidToken();
  const [headerSegment = "", payloadSegment = "", signatureSegment = ""] = segments;
  const kid = kidOf(decodeJsonObject(headerSegment));
  const claims = decodeJsonObject(payloadSegment);
  const signature = decodeBase64url(signatureSegment);
  if (kid === undefined || claims === undefined || signature === undefined) throw invalidToken();
  return {
    signingInput: new Uint8Array(new TextEncoder().encode(`${headerSegment}.${payloadSegment}`)),
    kid,
    claims,
    signature,
  };
}

/** Only RS256 with a non-empty kid is accepted, so `none` and HMAC tokens fail before any key lookup. */
function kidOf(header: JwtClaims | undefined): string | undefined {
  if (header?.alg !== "RS256") return undefined;
  return isNonEmptyString(header.kid) ? header.kid : undefined;
}

/** Strict alphabet and length: Buffer's base64url decoder silently skips characters it does not recognise. */
function decodeBase64url(segment: string): Uint8Array<ArrayBuffer> | undefined {
  const wellFormed = BASE64URL.test(segment) && segment.length % 4 !== 1;
  return wellFormed ? new Uint8Array(Buffer.from(segment, "base64url")) : undefined;
}

function decodeJsonObject(segment: string): JwtClaims | undefined {
  const bytes = decodeBase64url(segment);
  if (bytes === undefined) return undefined;
  return parseObject(Buffer.from(bytes).toString("utf8"));
}

function parseObject(text: string): JwtClaims | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

async function fetchKeySnapshot(
  fetchImpl: typeof fetch,
  nowMs: () => number,
): Promise<KeySnapshot> {
  const startedAtMs = nowMs();
  const response = await fetchJwks(fetchImpl);
  const keys = await importKeySet(await readJson(response));
  return {
    keys,
    fetchedAtMs: startedAtMs,
    expiresAtMs: startedAtMs + maxAgeMs(response.headers.get("cache-control")),
  };
}

async function fetchJwks(fetchImpl: typeof fetch): Promise<Response> {
  let response: Response;
  try {
    response = await fetchImpl(GOOGLE_JWKS_URL);
  } catch {
    throw new OAuthExchangeError("exchange-failed");
  }
  if (!response.ok) throw new OAuthExchangeError("exchange-failed");
  return response;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    const body: unknown = await response.json();
    return body;
  } catch {
    throw new OAuthExchangeError("exchange-failed");
  }
}

function maxAgeMs(cacheControl: string | null): number {
  const seconds = MAX_AGE.exec(cacheControl ?? "")?.[1];
  return seconds === undefined ? DEFAULT_MAX_AGE_MS : Number(seconds) * 1000;
}

async function importKeySet(body: unknown): Promise<ReadonlyMap<string, CryptoKey>> {
  const list: unknown = isRecord(body) ? body.keys : undefined;
  if (!Array.isArray(list)) throw new OAuthExchangeError("exchange-failed");
  const imported = await Promise.all(list.map(importRsaKey));
  return new Map(imported.filter((entry) => entry !== undefined));
}

/** Keys that are not RSA signing keys, or that WebCrypto rejects, are skipped rather than failing the whole set. */
async function importRsaKey(jwk: unknown): Promise<readonly [string, CryptoKey] | undefined> {
  if (!isRsaSigningKey(jwk)) return undefined;
  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      { kty: "RSA", n: jwk.n, e: jwk.e, ext: true },
      RSA_ALGORITHM,
      false,
      ["verify"],
    );
    return [jwk.kid, key];
  } catch {
    return undefined;
  }
}

function isRsaSigningKey(value: unknown): value is RsaSigningKey {
  if (!isRecord(value)) return false;
  return (
    value.kty === "RSA" &&
    isNonEmptyString(value.kid) &&
    isNonEmptyString(value.n) &&
    isNonEmptyString(value.e) &&
    hasSigningHints(value)
  );
}

function hasSigningHints(value: JwtClaims): boolean {
  return (
    (value.alg === undefined || value.alg === "RS256") &&
    (value.use === undefined || value.use === "sig")
  );
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isRecord(value: unknown): value is JwtClaims {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
