import { describe, expect, it } from "vitest";
import { pkceVerifier, randomState } from "../../application/auth/oauth-flow.js";
import { OAuthExchangeError } from "../../ports/oauth.js";
import {
  FAKE_GOOGLE_KID,
  createGoogleSigningKey,
  encodeSegment,
  jwksBody,
  signCompact,
  signIdToken,
  type GoogleSigningKey,
} from "../../test-support/fake-google-idp.js";
import {
  GOOGLE_JWKS_URL,
  createGoogleKeySource,
  verifyIdToken,
  type GoogleKeySource,
  type JwtClaims,
} from "./google-jwks.js";
import { createGoogleClient } from "./google.js";

const CLIENT_ID = "google-client-id";
const CLIENT_SECRET = "google-client-secret";
const REDIRECT_URI = "https://aporia.test/auth/oauth/google/callback";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const NONCE = "nonce-for-the-signed-token";
const T0 = Date.parse("2026-10-20T12:00:00Z");
const ONE_HOUR_MS = 60 * 60 * 1000;
const TWO_MINUTES_MS = 2 * 60 * 1000;
const DEFAULT_CACHE_CONTROL = "public, max-age=3600";

const primaryKey: Promise<GoogleSigningKey> = createGoogleSigningKey(FAKE_GOOGLE_KID);
/** Same kid as the published key, but a different key pair: a forged signer that claims Google's identifier. */
const strangerKey: Promise<GoogleSigningKey> = createGoogleSigningKey(FAKE_GOOGLE_KID);
/** A key Google rotates in later, under its own kid. */
const rotatedKey: Promise<GoogleSigningKey> = createGoogleSigningKey("rotated-kid");

interface UpstreamOptions {
  readonly keys: readonly GoogleSigningKey[];
  readonly idToken?: string;
  readonly cacheControl?: string | null;
}

interface Upstream {
  readonly fetch: typeof fetch;
  jwksFetches(): number;
  publish(keys: readonly GoogleSigningKey[]): void;
}

interface Clock {
  readonly now: () => number;
  advance(ms: number): void;
}

/** Google's endpoints as a fetch stub: the token endpoint returns `idToken`, the JWKS endpoint publishes `keys`. */
function upstream({
  keys,
  idToken = "",
  cacheControl = DEFAULT_CACHE_CONTROL,
}: UpstreamOptions): Upstream {
  let published = keys;
  let jwksFetches = 0;
  const fetchImpl = (input: RequestInfo | URL): Promise<Response> => {
    const url = urlOf(input);
    if (url === GOOGLE_JWKS_URL) {
      jwksFetches += 1;
      return Promise.resolve(jwksResponse(published, cacheControl));
    }
    if (url === TOKEN_URL)
      return Promise.resolve(json({ access_token: "access", id_token: idToken }));
    return Promise.resolve(new Response("not found", { status: 404 }));
  };
  return {
    fetch: fetchImpl,
    jwksFetches: () => jwksFetches,
    publish: (next) => {
      published = next;
    },
  };
}

function jwksResponse(keys: readonly GoogleSigningKey[], cacheControl: string | null): Response {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (cacheControl !== null) headers["cache-control"] = cacheControl;
  return new Response(jwksBody(keys), { headers });
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

function clockAt(startMs: number): Clock {
  let nowMs = startMs;
  return {
    now: () => nowMs,
    advance: (ms) => {
      nowMs += ms;
    },
  };
}

function sourceFor(up: Upstream, clock: Clock): GoogleKeySource {
  return createGoogleKeySource(up.fetch, clock.now);
}

/** Claims that pass every check when verified at T0. */
function claimsWith(overrides: JwtClaims = {}): JwtClaims {
  const nowSeconds = Math.floor(T0 / 1000);
  return {
    iss: "https://accounts.google.com",
    aud: CLIENT_ID,
    sub: "109876543210",
    email: "ada@example.com",
    email_verified: true,
    nonce: NONCE,
    iat: nowSeconds,
    exp: nowSeconds + 3600,
    ...overrides,
  };
}

function segmentsOf(token: string): readonly [string, string, string] {
  const [header = "", payload = "", signature = ""] = token.split(".");
  return [header, payload, signature];
}

async function captureError(promise: Promise<unknown>): Promise<OAuthExchangeError> {
  try {
    await promise;
  } catch (error: unknown) {
    if (error instanceof OAuthExchangeError) return error;
    throw error;
  }
  throw new Error("expected the verification to fail");
}

async function expectRejected(
  promise: Promise<unknown>,
  reason: OAuthExchangeError["reason"],
): Promise<void> {
  expect((await captureError(promise)).reason).toBe(reason);
}

describe("verifyIdToken signatures", () => {
  it("accepts a token signed by a key the JWKS publishes and returns its claims", async () => {
    const key = await primaryKey;
    const up = upstream({ keys: [key] });
    const token = await signIdToken(key, claimsWith());
    await expect(verifyIdToken(token, sourceFor(up, clockAt(T0)))).resolves.toMatchObject({
      sub: "109876543210",
    });
  });

  it("rejects a token whose payload was changed after signing", async () => {
    const key = await primaryKey;
    const [header, , signature] = segmentsOf(await signIdToken(key, claimsWith()));
    const forged = `${header}.${encodeSegment(claimsWith({ sub: "attacker-subject" }))}.${signature}`;
    const up = upstream({ keys: [key] });
    await expectRejected(verifyIdToken(forged, sourceFor(up, clockAt(T0))), "invalid-id-token");
  });

  it("rejects a token signed by a key Google does not publish, even under the same kid", async () => {
    const published = await primaryKey;
    const forged = await signIdToken(await strangerKey, claimsWith());
    const up = upstream({ keys: [published] });
    await expectRejected(verifyIdToken(forged, sourceFor(up, clockAt(T0))), "invalid-id-token");
  });

  it("rejects an unsigned token with alg none", async () => {
    const key = await primaryKey;
    const unsigned = `${encodeSegment({ alg: "none", typ: "JWT", kid: FAKE_GOOGLE_KID })}.${encodeSegment(claimsWith())}.`;
    const up = upstream({ keys: [key] });
    await expectRejected(verifyIdToken(unsigned, sourceFor(up, clockAt(T0))), "invalid-id-token");
    expect(up.jwksFetches()).toBe(0);
  });

  it("rejects an HS256 token even when its HMAC over the published key material is valid", async () => {
    const key = await primaryKey;
    const signingInput = `${encodeSegment({ alg: "HS256", typ: "JWT", kid: FAKE_GOOGLE_KID })}.${encodeSegment(claimsWith())}`;
    // Key-confusion attack: the public key JSON is used as the HMAC secret.
    const secret = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(JSON.stringify(key.publicJwk)),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const mac = Buffer.from(
      await crypto.subtle.sign("HMAC", secret, new TextEncoder().encode(signingInput)),
    ).toString("base64url");
    const up = upstream({ keys: [key] });
    await expectRejected(
      verifyIdToken(`${signingInput}.${mac}`, sourceFor(up, clockAt(T0))),
      "invalid-id-token",
    );
  });
});

describe("verifyIdToken malformed input and JWKS outage", () => {
  it("rejects an RS256 token without a kid", async () => {
    const key = await primaryKey;
    const token = await signCompact(key.privateKey, { alg: "RS256", typ: "JWT" }, claimsWith());
    const up = upstream({ keys: [key] });
    await expectRejected(verifyIdToken(token, sourceFor(up, clockAt(T0))), "invalid-id-token");
  });

  it("rejects a signature segment that is not strict base64url", async () => {
    const key = await primaryKey;
    // Buffer's base64url decoder would silently drop the "!" and accept the same signature bytes.
    const token = `${await signIdToken(key, claimsWith())}!`;
    const up = upstream({ keys: [key] });
    await expectRejected(verifyIdToken(token, sourceFor(up, clockAt(T0))), "invalid-id-token");
  });

  it("reports exchange-failed when the JWKS endpoint is unavailable", async () => {
    const key = await primaryKey;
    const token = await signIdToken(key, claimsWith());
    const unavailable = createGoogleKeySource(
      () => Promise.resolve(new Response("down", { status: 503 })),
      () => T0,
    );
    await expectRejected(verifyIdToken(token, unavailable), "exchange-failed");
  });
});

describe("verifyIdToken key cache", () => {
  it("does not refetch the JWKS for a second token within the cache lifetime", async () => {
    const key = await primaryKey;
    const up = upstream({ keys: [key] });
    const source = sourceFor(up, clockAt(T0));
    await verifyIdToken(await signIdToken(key, claimsWith()), source);
    await verifyIdToken(await signIdToken(key, claimsWith()), source);
    expect(up.jwksFetches()).toBe(1);
  });

  it("refetches once the Cache-Control max-age has elapsed", async () => {
    const key = await primaryKey;
    const up = upstream({ keys: [key] });
    const clock = clockAt(T0);
    const source = sourceFor(up, clock);
    await verifyIdToken(await signIdToken(key, claimsWith()), source);
    clock.advance(ONE_HOUR_MS + 1000);
    await verifyIdToken(await signIdToken(key, claimsWith()), source);
    expect(up.jwksFetches()).toBe(2);
  });

  it("caches for one hour when the JWKS response carries no max-age", async () => {
    const key = await primaryKey;
    const up = upstream({ keys: [key], cacheControl: null });
    const clock = clockAt(T0);
    const source = sourceFor(up, clock);
    await verifyIdToken(await signIdToken(key, claimsWith()), source);
    clock.advance(ONE_HOUR_MS - 60_000);
    await verifyIdToken(await signIdToken(key, claimsWith()), source);
    expect(up.jwksFetches()).toBe(1);
    clock.advance(120_000);
    await verifyIdToken(await signIdToken(key, claimsWith()), source);
    expect(up.jwksFetches()).toBe(2);
  });
});

describe("verifyIdToken unknown kid", () => {
  it("refetches at most once for an unknown kid and then rejects it", async () => {
    const key = await primaryKey;
    const unknown = await rotatedKey;
    const up = upstream({ keys: [key] });
    const clock = clockAt(T0);
    const source = sourceFor(up, clock);
    await verifyIdToken(await signIdToken(key, claimsWith()), source);
    clock.advance(TWO_MINUTES_MS);
    const rotated = await signIdToken(unknown, claimsWith());
    await expectRejected(verifyIdToken(rotated, source), "invalid-id-token");
    expect(up.jwksFetches()).toBe(2);
    await expectRejected(verifyIdToken(rotated, source), "invalid-id-token");
    expect(up.jwksFetches()).toBe(2);
  });

  it("picks up a rotated key after a single refetch", async () => {
    const key = await primaryKey;
    const next = await rotatedKey;
    const up = upstream({ keys: [key] });
    const clock = clockAt(T0);
    const source = sourceFor(up, clock);
    await verifyIdToken(await signIdToken(key, claimsWith()), source);
    up.publish([key, next]);
    clock.advance(TWO_MINUTES_MS);
    await expect(
      verifyIdToken(await signIdToken(next, claimsWith()), source),
    ).resolves.toMatchObject({ sub: "109876543210" });
    expect(up.jwksFetches()).toBe(2);
  });
});

describe("createGoogleClient claim checks on a verified token", () => {
  async function exchange(
    idToken: string,
    nowMs: number = T0,
    nonce: string = NONCE,
  ): Promise<unknown> {
    const up = upstream({ keys: [await primaryKey], idToken });
    const client = createGoogleClient(
      { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      up.fetch,
      () => nowMs,
    );
    return client.exchangeCode({
      code: "code",
      codeVerifier: pkceVerifier(),
      nonce,
      redirectUri: REDIRECT_URI,
    });
  }

  it("accepts a validly signed token and returns the identity claims", async () => {
    const token = await signIdToken(await primaryKey, claimsWith({ name: "Ada Lovelace" }));
    await expect(exchange(token)).resolves.toEqual({
      subject: "109876543210",
      email: "ada@example.com",
      emailVerified: true,
      displayName: "Ada Lovelace",
    });
  });

  it("rejects an expired token as invalid-id-token", async () => {
    const token = await signIdToken(await primaryKey, claimsWith());
    await expectRejected(exchange(token, T0 + 2 * ONE_HOUR_MS), "invalid-id-token");
  });

  it("rejects a token issued for another audience as invalid-id-token", async () => {
    const token = await signIdToken(await primaryKey, claimsWith({ aud: "someone-elses-client" }));
    await expectRejected(exchange(token), "invalid-id-token");
  });

  it("rejects a nonce mismatch as invalid-id-token", async () => {
    const token = await signIdToken(await primaryKey, claimsWith());
    await expectRejected(exchange(token, T0, randomState()), "invalid-id-token");
  });
});
