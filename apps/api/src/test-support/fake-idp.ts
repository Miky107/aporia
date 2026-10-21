// In-memory identity provider for OAuth tests (ADR-037 §6). It answers the Google token endpoint and JWKS, the GitHub
// token endpoint and GitHub's user endpoints without touching the network. Google ID tokens are signed RS256 with a
// key pair generated on first use. Codes are single use; PKCE and redirect_uri are checked with an independent
// SHA-256 computation, so the helper does not rely on the code under test.
import { createHash, randomBytes } from "node:crypto";
import type { OAuthProviderName } from "../ports/auth-store.js";
import {
  FAKE_GOOGLE_KID,
  createGoogleSigningKey,
  jwksBody,
  signIdToken,
  type GoogleSigningKey,
} from "./fake-google-idp.js";

export interface FakeIdp {
  readonly fetch: typeof fetch;
  issueCode(input: {
    readonly provider: OAuthProviderName;
    readonly subject: string;
    readonly email: string;
    readonly emailVerified: boolean;
    readonly displayName?: string;
    readonly nonce: string;
    readonly codeChallenge: string;
    readonly redirectUri: string;
    readonly clientId: string;
  }): string;
  readonly requests: readonly string[];
}

interface IssuedCode {
  readonly provider: OAuthProviderName;
  readonly subject: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly displayName: string | undefined;
  readonly nonce: string;
  readonly codeChallenge: string;
  readonly redirectUri: string;
  readonly clientId: string;
}

interface IdpState {
  readonly codes: Map<string, IssuedCode>;
  readonly accessTokens: Map<string, IssuedCode>;
  googleKey: Promise<GoogleSigningKey> | undefined;
}

type Fields = Readonly<Record<string, unknown>>;
type Redemption = { readonly issued: IssuedCode } | { readonly error: string };
type Handler = (state: IdpState, init: RequestInit | undefined) => Response | Promise<Response>;

const GOOGLE_ISSUER = "https://accounts.google.com";
const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ID_TOKEN_LIFETIME_SECONDS = 3600;
const JWKS_CACHE_CONTROL = "public, max-age=3600, must-revalidate, no-transform";

const ROUTES = new Map<string, Handler>([
  ["https://oauth2.googleapis.com/token", googleToken],
  [GOOGLE_JWKS_URL, googleJwks],
  ["https://github.com/login/oauth/access_token", githubToken],
  ["https://api.github.com/user", githubUser],
  ["https://api.github.com/user/emails", githubEmails],
]);

export function createFakeIdp(): FakeIdp {
  const state: IdpState = { codes: new Map(), accessTokens: new Map(), googleKey: undefined };
  const requests: string[] = [];
  const fetchImpl = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
    Promise.resolve().then(() => {
      const url = urlOf(input);
      requests.push(url);
      const handler = ROUTES.get(url);
      return handler === undefined
        ? jsonResponse({ error: "not_found" }, 404)
        : handler(state, init);
    });
  return {
    fetch: fetchImpl,
    issueCode: (input) => {
      const code = randomBytes(24).toString("base64url");
      state.codes.set(code, {
        provider: input.provider,
        subject: input.subject,
        email: input.email,
        emailVerified: input.emailVerified,
        displayName: input.displayName,
        nonce: input.nonce,
        codeChallenge: input.codeChallenge,
        redirectUri: input.redirectUri,
        clientId: input.clientId,
      });
      return code;
    },
    requests,
  };
}

async function googleToken(state: IdpState, init: RequestInit | undefined): Promise<Response> {
  const result = redeem(state, "google", formFields(init));
  if ("error" in result) return jsonResponse({ error: result.error }, 400);
  const { issued } = result;
  const now = Math.floor(Date.now() / 1000);
  const idToken = await signIdToken(await googleKey(state), {
    iss: GOOGLE_ISSUER,
    aud: issued.clientId,
    sub: issued.subject,
    email: issued.email,
    email_verified: issued.emailVerified,
    name: issued.displayName,
    nonce: issued.nonce,
    iat: now,
    exp: now + ID_TOKEN_LIFETIME_SECONDS,
  });
  return jsonResponse({
    access_token: newToken(),
    token_type: "Bearer",
    expires_in: ID_TOKEN_LIFETIME_SECONDS,
    id_token: idToken,
  });
}

async function googleJwks(state: IdpState): Promise<Response> {
  const key = await googleKey(state);
  const headers = { "content-type": "application/json", "cache-control": JWKS_CACHE_CONTROL };
  return new Response(jwksBody([key]), { status: 200, headers });
}

/** One key pair per fake IdP, generated on first use so the synchronous factory stays synchronous. */
function googleKey(state: IdpState): Promise<GoogleSigningKey> {
  state.googleKey ??= createGoogleSigningKey(FAKE_GOOGLE_KID);
  return state.googleKey;
}

function githubToken(state: IdpState, init: RequestInit | undefined): Response {
  const result = redeem(state, "github", jsonFields(init));
  if ("error" in result) return jsonResponse({ error: result.error }, 400);
  const accessToken = newToken();
  state.accessTokens.set(accessToken, result.issued);
  return jsonResponse({
    access_token: accessToken,
    token_type: "bearer",
    scope: "read:user,user:email",
  });
}

function githubUser(state: IdpState, init: RequestInit | undefined): Response {
  const issued = accountFor(state, init);
  if (issued === undefined) return unauthorized();
  return jsonResponse({ id: numericId(issued.subject), name: issued.displayName ?? null });
}

function githubEmails(state: IdpState, init: RequestInit | undefined): Response {
  const issued = accountFor(state, init);
  if (issued === undefined) return unauthorized();
  return jsonResponse([
    { email: issued.email, primary: true, verified: issued.emailVerified, visibility: null },
  ]);
}

/** Codes are consumed on first presentation, whatever the outcome (RFC 6749 section 4.1.2). */
function redeem(state: IdpState, provider: OAuthProviderName, fields: Fields): Redemption {
  const code = textField(fields, "code") ?? "";
  const issued = state.codes.get(code);
  state.codes.delete(code);
  if (issued === undefined || issued.provider !== provider)
    return { error: "bad_verification_code" };
  if (!matchesGrant(issued, fields)) return { error: "invalid_grant" };
  return { issued };
}

function matchesGrant(issued: IssuedCode, fields: Fields): boolean {
  const verifier = textField(fields, "code_verifier");
  return (
    verifier !== undefined &&
    challengeOf(verifier) === issued.codeChallenge &&
    textField(fields, "redirect_uri") === issued.redirectUri
  );
}

function accountFor(state: IdpState, init: RequestInit | undefined): IssuedCode | undefined {
  const header = new Headers(init?.headers).get("authorization") ?? "";
  return state.accessTokens.get(header.replace(/^Bearer /u, ""));
}

function formFields(init: RequestInit | undefined): Fields {
  return Object.fromEntries(new URLSearchParams(bodyText(init)));
}

function jsonFields(init: RequestInit | undefined): Fields {
  const parsed: unknown = JSON.parse(bodyText(init));
  return isRecord(parsed) ? parsed : {};
}

function bodyText(init: RequestInit | undefined): string {
  return typeof init?.body === "string" ? init.body : "";
}

function textField(fields: Fields, key: string): string | undefined {
  const value = fields[key];
  return typeof value === "string" ? value : undefined;
}

function challengeOf(verifier: string): string {
  return createHash("sha256").update(verifier, "utf8").digest("base64url");
}

function numericId(subject: string): number | string {
  return /^\d+$/u.test(subject) ? Number(subject) : subject;
}

function newToken(): string {
  return randomBytes(24).toString("base64url");
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function unauthorized(): Response {
  return jsonResponse({ message: "Bad credentials" }, 401);
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
