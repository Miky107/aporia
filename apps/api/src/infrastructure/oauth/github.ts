// GitHub OAuth adapter (ADR-037 §6). GitHub issues no ID token and echoes no nonce, so the authorization request
// carries no `nonce`; `state` and PKCE (S256) protect the flow instead. Identity comes from the REST API.
import {
  OAuthExchangeError,
  type OAuthAuthorizeInput,
  type OAuthExchangeInput,
  type OAuthIdentityClaims,
  type OAuthProviderClient,
} from "../../ports/oauth.js";

export interface GithubConfig {
  readonly clientId: string;
  readonly clientSecret: string;
}

interface Profile {
  readonly subject: string;
  readonly displayName: string | null;
}

interface EmailEntry {
  readonly email: string;
  readonly primary: boolean;
  readonly verified: boolean;
}

const AUTHORIZE_ENDPOINT = "https://github.com/login/oauth/authorize";
const TOKEN_ENDPOINT = "https://github.com/login/oauth/access_token";
const USER_ENDPOINT = "https://api.github.com/user";
const EMAILS_ENDPOINT = "https://api.github.com/user/emails";
const SCOPE = "read:user user:email";
const USER_AGENT = "aporia-api";

export function createGithubClient(
  config: GithubConfig,
  fetchImpl: typeof fetch = globalThis.fetch,
): OAuthProviderClient {
  return {
    name: "github",
    authorizationUrl: (input) => buildAuthorizationUrl(config.clientId, input),
    exchangeCode: async (input) => {
      const accessToken = await requestAccessToken(fetchImpl, config, input);
      const user = await getApiJson(fetchImpl, USER_ENDPOINT, accessToken);
      const emails = await getApiJson(fetchImpl, EMAILS_ENDPOINT, accessToken);
      return toIdentityClaims(user, emails);
    },
  };
}

function buildAuthorizationUrl(clientId: string, input: OAuthAuthorizeInput): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: input.redirectUri,
    scope: SCOPE,
    state: input.state,
    code_challenge: input.codeChallenge,
    code_challenge_method: "S256",
  });
  return `${AUTHORIZE_ENDPOINT}?${params.toString()}`;
}

async function requestAccessToken(
  fetchImpl: typeof fetch,
  config: GithubConfig,
  input: OAuthExchangeInput,
): Promise<string> {
  const response = await fetchImpl(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code: input.code,
      redirect_uri: input.redirectUri,
      code_verifier: input.codeVerifier,
    }),
  });
  if (!response.ok) throw new OAuthExchangeError("exchange-failed");
  const payload = await readJson(response);
  // GitHub reports a rejected code as HTTP 200 with an `error` member.
  const token = isRecord(payload) && payload.error === undefined ? payload.access_token : undefined;
  if (typeof token !== "string" || token.length === 0)
    throw new OAuthExchangeError("exchange-failed");
  return token;
}

async function getApiJson(
  fetchImpl: typeof fetch,
  url: string,
  accessToken: string,
): Promise<unknown> {
  const response = await fetchImpl(url, {
    headers: {
      authorization: `Bearer ${accessToken}`,
      accept: "application/vnd.github+json",
      "user-agent": USER_AGENT,
    },
  });
  if (!response.ok) throw new OAuthExchangeError("exchange-failed");
  return readJson(response);
}

async function readJson(response: Response): Promise<unknown> {
  try {
    const body: unknown = await response.json();
    return body;
  } catch {
    throw new OAuthExchangeError("exchange-failed");
  }
}

function toIdentityClaims(user: unknown, emails: unknown): OAuthIdentityClaims {
  const profile = readProfile(user);
  const email = pickEmail(emailEntries(emails));
  if (email === undefined) throw new OAuthExchangeError("email-unavailable");
  return {
    subject: profile.subject,
    email: email.email,
    emailVerified: email.verified,
    displayName: profile.displayName,
  };
}

function readProfile(user: unknown): Profile {
  if (!isRecord(user) || (typeof user.id !== "number" && typeof user.id !== "string")) {
    throw new OAuthExchangeError("exchange-failed");
  }
  return { subject: String(user.id), displayName: nonEmptyString(user.name) };
}

/** Primary entry first (even when unverified, as the flag reports it), then the first verified one, then the first. */
function pickEmail(entries: readonly EmailEntry[]): EmailEntry | undefined {
  return (
    entries.find((entry) => entry.primary) ?? entries.find((entry) => entry.verified) ?? entries[0]
  );
}

function emailEntries(value: unknown): EmailEntry[] {
  if (!Array.isArray(value)) return [];
  return value.map(toEmailEntry).filter((entry): entry is EmailEntry => entry !== undefined);
}

function toEmailEntry(item: unknown): EmailEntry | undefined {
  if (!isRecord(item) || typeof item.email !== "string" || item.email.length === 0)
    return undefined;
  return { email: item.email, primary: item.primary === true, verified: item.verified === true };
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
