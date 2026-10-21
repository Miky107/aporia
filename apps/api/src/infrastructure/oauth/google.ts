// Google OpenID Connect adapter (ADR-037 §6). The ID token signature is verified against Google's JWKS (google-jwks.ts),
// and issuer, audience, expiry and nonce are checked on the verified claims.
import {
  OAuthExchangeError,
  type OAuthAuthorizeInput,
  type OAuthExchangeInput,
  type OAuthIdentityClaims,
  type OAuthProviderClient,
} from "../../ports/oauth.js";
import { createGoogleKeySource, verifyIdToken, type JwtClaims } from "./google-jwks.js";

export interface GoogleConfig {
  readonly clientId: string;
  readonly clientSecret: string;
}

type Claims = JwtClaims;

const AUTHORIZE_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const SCOPE = "openid email profile";
const ISSUERS: readonly string[] = ["https://accounts.google.com", "accounts.google.com"];

export function createGoogleClient(
  config: GoogleConfig,
  fetchImpl: typeof fetch = globalThis.fetch,
  nowMs: () => number = () => Date.now(),
): OAuthProviderClient {
  const keys = createGoogleKeySource(fetchImpl, nowMs);
  return {
    name: "google",
    authorizationUrl: (input) => buildAuthorizationUrl(config.clientId, input),
    exchangeCode: async (input) => {
      const idToken = await requestIdToken(fetchImpl, config, input);
      const claims = await verifyIdToken(idToken, keys);
      const subject = verifiedSubject(claims, {
        clientId: config.clientId,
        nonce: input.nonce,
        nowSeconds: nowMs() / 1000,
      });
      return toIdentityClaims(subject, claims);
    },
  };
}

function buildAuthorizationUrl(clientId: string, input: OAuthAuthorizeInput): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: input.redirectUri,
    response_type: "code",
    scope: SCOPE,
    state: input.state,
    nonce: input.nonce,
    code_challenge: input.codeChallenge,
    code_challenge_method: "S256",
  });
  return `${AUTHORIZE_ENDPOINT}?${params.toString()}`;
}

async function requestIdToken(
  fetchImpl: typeof fetch,
  config: GoogleConfig,
  input: OAuthExchangeInput,
): Promise<string> {
  const body = new URLSearchParams({
    code: input.code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: input.redirectUri,
    grant_type: "authorization_code",
    code_verifier: input.codeVerifier,
  });
  const response = await fetchImpl(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: body.toString(),
  });
  if (!response.ok) throw new OAuthExchangeError("exchange-failed");
  const payload = await readJson(response);
  const idToken = isRecord(payload) ? payload.id_token : undefined;
  if (typeof idToken !== "string") throw new OAuthExchangeError("exchange-failed");
  return idToken;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    const body: unknown = await response.json();
    return body;
  } catch {
    throw new OAuthExchangeError("exchange-failed");
  }
}

interface IdTokenExpectation {
  readonly clientId: string;
  readonly nonce: string;
  readonly nowSeconds: number;
}

function verifiedSubject(claims: Claims, expected: IdTokenExpectation): string {
  if (
    !isTrustedToken(claims, expected) ||
    typeof claims.sub !== "string" ||
    claims.sub.length === 0
  ) {
    throw new OAuthExchangeError("invalid-id-token");
  }
  return claims.sub;
}

function isTrustedToken(claims: Claims, expected: IdTokenExpectation): boolean {
  return (
    typeof claims.iss === "string" &&
    ISSUERS.includes(claims.iss) &&
    audienceIncludes(claims.aud, expected.clientId) &&
    typeof claims.exp === "number" &&
    claims.exp > expected.nowSeconds &&
    claims.nonce === expected.nonce
  );
}

function audienceIncludes(aud: unknown, clientId: string): boolean {
  return Array.isArray(aud) ? aud.some((entry: unknown) => entry === clientId) : aud === clientId;
}

function toIdentityClaims(subject: string, claims: Claims): OAuthIdentityClaims {
  const email = claims.email;
  if (typeof email !== "string" || email.length === 0)
    throw new OAuthExchangeError("email-unavailable");
  return {
    subject,
    email,
    emailVerified: claims.email_verified === true || claims.email_verified === "true",
    displayName: nonEmptyString(claims.name),
  };
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function isRecord(value: unknown): value is Claims {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
