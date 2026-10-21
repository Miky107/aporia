import { describe, expect, it } from "vitest";
import { pkceChallenge, pkceVerifier, randomState } from "../../application/auth/oauth-flow.js";
import { OAuthExchangeError, type OAuthExchangeInput } from "../../ports/oauth.js";
import { createFakeIdp, type FakeIdp } from "../../test-support/fake-idp.js";
import { createGithubClient } from "./github.js";

const CLIENT_ID = "github-client-id";
const CLIENT_SECRET = "github-client-secret";
const REDIRECT_URI = "https://aporia.test/auth/oauth/github/callback";
const TOKEN_URL = "https://github.com/login/oauth/access_token";
const USER_URL = "https://api.github.com/user";
const EMAILS_URL = "https://api.github.com/user/emails";

interface Attempt {
  readonly verifier: string;
  readonly challenge: string;
  readonly state: string;
}

type IssueInput = Parameters<FakeIdp["issueCode"]>[0];

interface EmailRow {
  readonly email: string;
  readonly primary: boolean;
  readonly verified: boolean;
}

function newAttempt(): Attempt {
  const verifier = pkceVerifier();
  return { verifier, challenge: pkceChallenge(verifier), state: randomState() };
}

function issue(idp: FakeIdp, attempt: Attempt, overrides: Partial<IssueInput> = {}): string {
  const base: IssueInput = {
    provider: "github",
    subject: "583231",
    email: "ada@example.com",
    emailVerified: true,
    displayName: "Ada Lovelace",
    nonce: "", // GitHub has no nonce; the fake echoes it unused.
    codeChallenge: attempt.challenge,
    redirectUri: REDIRECT_URI,
    clientId: CLIENT_ID,
  };
  return idp.issueCode({ ...base, ...overrides });
}

function exchangeInput(attempt: Attempt, code: string): OAuthExchangeInput {
  return { code, codeVerifier: attempt.verifier, nonce: "", redirectUri: REDIRECT_URI };
}

function client(fetchImpl: typeof fetch) {
  return createGithubClient({ clientId: CLIENT_ID, clientSecret: CLIENT_SECRET }, fetchImpl);
}

/** Replaces the response of one URL and delegates every other request to the fake. */
function overrideRoute(idp: FakeIdp, url: string, body: unknown, status = 200): typeof fetch {
  return (input, init) => {
    if (urlOf(input) !== url) return idp.fetch(input, init);
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
    );
  };
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

async function captureError(promise: Promise<unknown>): Promise<OAuthExchangeError> {
  try {
    await promise;
  } catch (error: unknown) {
    if (error instanceof OAuthExchangeError) return error;
    throw error;
  }
  throw new Error("expected the exchange to fail");
}

describe("createGithubClient.authorizationUrl", () => {
  it("requests read:user and user:email with S256 and no nonce", () => {
    const attempt = newAttempt();
    const url = new URL(
      client(createFakeIdp().fetch).authorizationUrl({
        state: attempt.state,
        nonce: "unused",
        codeChallenge: attempt.challenge,
        redirectUri: REDIRECT_URI,
      }),
    );
    expect(`${url.origin}${url.pathname}`).toBe("https://github.com/login/oauth/authorize");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      scope: "read:user user:email",
      state: attempt.state,
      code_challenge: attempt.challenge,
      code_challenge_method: "S256",
    });
  });
});

describe("createGithubClient.exchangeCode", () => {
  it("returns the primary verified email with the user id as subject", async () => {
    const idp = createFakeIdp();
    const attempt = newAttempt();
    const code = issue(idp, attempt);
    await expect(client(idp.fetch).exchangeCode(exchangeInput(attempt, code))).resolves.toEqual({
      subject: "583231",
      email: "ada@example.com",
      emailVerified: true,
      displayName: "Ada Lovelace",
    });
    expect(idp.requests).toEqual([TOKEN_URL, USER_URL, EMAILS_URL]);
  });

  it("returns emailVerified false for a primary but unverified email", async () => {
    const idp = createFakeIdp();
    const attempt = newAttempt();
    const code = issue(idp, attempt, { emailVerified: false });
    const claims = await client(idp.fetch).exchangeCode(exchangeInput(attempt, code));
    expect(claims.email).toBe("ada@example.com");
    expect(claims.emailVerified).toBe(false);
  });

  it("reports email-unavailable when the account has no emails", async () => {
    const idp = createFakeIdp();
    const attempt = newAttempt();
    const code = issue(idp, attempt);
    const error = await captureError(
      client(overrideRoute(idp, EMAILS_URL, [])).exchangeCode(exchangeInput(attempt, code)),
    );
    expect(error).toBeInstanceOf(OAuthExchangeError);
    expect(error.reason).toBe("email-unavailable");
  });
});

describe("createGithubClient.exchangeCode failures", () => {
  it("rejects a bad code as exchange-failed without echoing the code or the secret", async () => {
    const idp = createFakeIdp();
    const attempt = newAttempt();
    const code = "never-issued-code-456";
    const error = await captureError(client(idp.fetch).exchangeCode(exchangeInput(attempt, code)));
    expect(error.reason).toBe("exchange-failed");
    expect(error.message).not.toContain(code);
    expect(error.message).not.toContain(CLIENT_SECRET);
  });

  it("treats an error member in a 200 token response as exchange-failed", async () => {
    const idp = createFakeIdp();
    const attempt = newAttempt();
    const code = issue(idp, attempt);
    const error = await captureError(
      client(overrideRoute(idp, TOKEN_URL, { error: "bad_verification_code" })).exchangeCode(
        exchangeInput(attempt, code),
      ),
    );
    expect(error.reason).toBe("exchange-failed");
  });

  it("fails with exchange-failed when the user endpoint is unavailable", async () => {
    const idp = createFakeIdp();
    const attempt = newAttempt();
    const code = issue(idp, attempt);
    const error = await captureError(
      client(overrideRoute(idp, USER_URL, { message: "Forbidden" }, 403)).exchangeCode(
        exchangeInput(attempt, code),
      ),
    );
    expect(error.reason).toBe("exchange-failed");
  });
});

describe("createGithubClient.exchangeCode email selection", () => {
  it.each<[string, EmailRow[], string, boolean]>([
    [
      "a verified entry when there is no primary",
      [
        { email: "old@example.com", primary: false, verified: false },
        { email: "new@example.com", primary: false, verified: true },
      ],
      "new@example.com",
      true,
    ],
    [
      "the primary entry over an earlier verified one",
      [
        { email: "other@example.com", primary: false, verified: true },
        { email: "main@example.com", primary: true, verified: true },
      ],
      "main@example.com",
      true,
    ],
    [
      "the first entry, unverified, when none is primary or verified",
      [
        { email: "first@example.com", primary: false, verified: false },
        { email: "second@example.com", primary: false, verified: false },
      ],
      "first@example.com",
      false,
    ],
  ])("selects %s", async (_label, rows, expectedEmail, expectedVerified) => {
    const idp = createFakeIdp();
    const attempt = newAttempt();
    const code = issue(idp, attempt);
    const claims = await client(overrideRoute(idp, EMAILS_URL, rows)).exchangeCode(
      exchangeInput(attempt, code),
    );
    expect(claims).toMatchObject({ email: expectedEmail, emailVerified: expectedVerified });
  });
});
