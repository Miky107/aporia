import { describe, expect, it } from "vitest";
import { pkceChallenge, pkceVerifier, randomState } from "../../application/auth/oauth-flow.js";
import { OAuthExchangeError, type OAuthExchangeInput } from "../../ports/oauth.js";
import { createFakeIdp, type FakeIdp } from "../../test-support/fake-idp.js";
import {
  FAKE_GOOGLE_KID,
  createGoogleSigningKey,
  jwksBody,
  signIdToken,
} from "../../test-support/fake-google-idp.js";
import { GOOGLE_JWKS_URL } from "./google-jwks.js";
import { createGoogleClient } from "./google.js";

const CLIENT_ID = "google-client-id";
const CLIENT_SECRET = "google-client-secret";
const REDIRECT_URI = "https://aporia.test/auth/oauth/google/callback";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const signingKey = createGoogleSigningKey(FAKE_GOOGLE_KID);

interface Attempt {
  readonly verifier: string;
  readonly challenge: string;
  readonly nonce: string;
  readonly state: string;
}

function newAttempt(): Attempt {
  const verifier = pkceVerifier();
  return {
    verifier,
    challenge: pkceChallenge(verifier),
    nonce: randomState(),
    state: randomState(),
  };
}

type IssueInput = Parameters<FakeIdp["issueCode"]>[0];

function baseInput(attempt: Attempt): Omit<IssueInput, "displayName"> {
  return {
    provider: "google",
    subject: "109876543210",
    email: "ada@example.com",
    emailVerified: true,
    nonce: attempt.nonce,
    codeChallenge: attempt.challenge,
    redirectUri: REDIRECT_URI,
    clientId: CLIENT_ID,
  };
}

function issue(idp: FakeIdp, attempt: Attempt, overrides: Partial<IssueInput> = {}): string {
  return idp.issueCode({ displayName: "Ada Lovelace", ...baseInput(attempt), ...overrides });
}

function exchangeInput(
  attempt: Attempt,
  code: string,
  overrides: Partial<OAuthExchangeInput> = {},
): OAuthExchangeInput {
  return {
    code,
    codeVerifier: attempt.verifier,
    nonce: attempt.nonce,
    redirectUri: REDIRECT_URI,
    ...overrides,
  };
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

/** RS256 ID token signed by the fake Google key, with claims valid unless overridden. */
async function idTokenWith(
  nonce: string,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const claims: Record<string, unknown> = {
    iss: "https://accounts.google.com",
    aud: CLIENT_ID,
    sub: "109876543210",
    email: "ada@example.com",
    email_verified: true,
    nonce,
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...overrides,
  };
  return signIdToken(await signingKey, claims);
}

/** Fetch stub: the token endpoint answers with `tokenBody`, and the JWKS endpoint publishes the fake Google key. */
function stubGoogle(tokenBody: string, status = 200): typeof fetch {
  return async (input: RequestInfo | URL) => {
    if (urlOf(input) === GOOGLE_JWKS_URL) {
      return new Response(jwksBody([await signingKey]), {
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(tokenBody, { status, headers: { "content-type": "application/json" } });
  };
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

/** Fixtures shared by the tests that stub upstream responses: one nonce and one attempt for the whole group. */
const stubNonce = randomState();
const stubAttempt = { verifier: pkceVerifier(), challenge: "", nonce: stubNonce, state: "" };

function stubbedClient(fetchImpl: typeof fetch) {
  return createGoogleClient({ clientId: CLIENT_ID, clientSecret: CLIENT_SECRET }, fetchImpl);
}

describe("createGoogleClient.authorizationUrl", () => {
  it("builds an S256 request for the openid, email and profile scopes", () => {
    const client = createGoogleClient(
      { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      createFakeIdp().fetch,
    );
    const attempt = newAttempt();
    const url = new URL(
      client.authorizationUrl({
        state: attempt.state,
        nonce: attempt.nonce,
        codeChallenge: attempt.challenge,
        redirectUri: REDIRECT_URI,
      }),
    );
    expect(`${url.origin}${url.pathname}`).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: "code",
      scope: "openid email profile",
      state: attempt.state,
      nonce: attempt.nonce,
      code_challenge: attempt.challenge,
      code_challenge_method: "S256",
    });
  });
});

describe("createGoogleClient.exchangeCode", () => {
  it("returns the identity claims of a valid exchange", async () => {
    const idp = createFakeIdp();
    const client = createGoogleClient(
      { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      idp.fetch,
    );
    const attempt = newAttempt();
    const code = issue(idp, attempt);
    await expect(client.exchangeCode(exchangeInput(attempt, code))).resolves.toEqual({
      subject: "109876543210",
      email: "ada@example.com",
      emailVerified: true,
      displayName: "Ada Lovelace",
    });
    expect(idp.requests).toContain(TOKEN_URL);
  });

  it("rejects a nonce mismatch as invalid-id-token", async () => {
    const idp = createFakeIdp();
    const client = createGoogleClient(
      { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      idp.fetch,
    );
    const attempt = newAttempt();
    const code = issue(idp, attempt);
    const error = await captureError(
      client.exchangeCode(exchangeInput(attempt, code, { nonce: randomState() })),
    );
    expect(error).toBeInstanceOf(OAuthExchangeError);
    expect(error.reason).toBe("invalid-id-token");
  });
});

describe("createGoogleClient.exchangeCode ID token claims", () => {
  it("rejects an ID token issued for another client as invalid-id-token", async () => {
    const idp = createFakeIdp();
    const client = createGoogleClient(
      { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      idp.fetch,
    );
    const attempt = newAttempt();
    const code = issue(idp, attempt, { clientId: "someone-elses-client" });
    const error = await captureError(client.exchangeCode(exchangeInput(attempt, code)));
    expect(error.reason).toBe("invalid-id-token");
  });

  it("rejects an expired ID token as invalid-id-token", async () => {
    const idp = createFakeIdp();
    const twoHoursLater = () => Date.now() + 2 * 60 * 60 * 1000;
    const client = createGoogleClient(
      { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      idp.fetch,
      twoHoursLater,
    );
    const attempt = newAttempt();
    const code = issue(idp, attempt);
    const error = await captureError(client.exchangeCode(exchangeInput(attempt, code)));
    expect(error.reason).toBe("invalid-id-token");
  });

  it("returns emailVerified false for an unverified address", async () => {
    const idp = createFakeIdp();
    const client = createGoogleClient(
      { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      idp.fetch,
    );
    const attempt = newAttempt();
    const code = issue(idp, attempt, { emailVerified: false });
    const claims = await client.exchangeCode(exchangeInput(attempt, code));
    expect(claims.emailVerified).toBe(false);
    expect(claims.email).toBe("ada@example.com");
  });
});

describe("createGoogleClient.exchangeCode claims and failures", () => {
  it("maps an absent name to a null display name", async () => {
    const idp = createFakeIdp();
    const client = createGoogleClient(
      { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      idp.fetch,
    );
    const attempt = newAttempt();
    const code = idp.issueCode(baseInput(attempt));
    await expect(client.exchangeCode(exchangeInput(attempt, code))).resolves.toMatchObject({
      displayName: null,
    });
  });

  it("rejects an unknown code as exchange-failed without echoing the code or the secret", async () => {
    const idp = createFakeIdp();
    const client = createGoogleClient(
      { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      idp.fetch,
    );
    const attempt = newAttempt();
    const code = "never-issued-code-123";
    const error = await captureError(client.exchangeCode(exchangeInput(attempt, code)));
    expect(error).toBeInstanceOf(OAuthExchangeError);
    expect(error.reason).toBe("exchange-failed");
    expect(error.message).not.toContain(code);
    expect(error.message).not.toContain(CLIENT_SECRET);
  });

  it("rejects a reused code as exchange-failed", async () => {
    const idp = createFakeIdp();
    const client = createGoogleClient(
      { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      idp.fetch,
    );
    const attempt = newAttempt();
    const code = issue(idp, attempt);
    await client.exchangeCode(exchangeInput(attempt, code));
    const error = await captureError(client.exchangeCode(exchangeInput(attempt, code)));
    expect(error.reason).toBe("exchange-failed");
  });

  it("rejects a wrong PKCE verifier as exchange-failed", async () => {
    const idp = createFakeIdp();
    const client = createGoogleClient(
      { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      idp.fetch,
    );
    const attempt = newAttempt();
    const code = issue(idp, attempt);
    const error = await captureError(
      client.exchangeCode(exchangeInput(attempt, code, { codeVerifier: pkceVerifier() })),
    );
    expect(error.reason).toBe("exchange-failed");
  });
});

describe("createGoogleClient.exchangeCode with stubbed upstream responses", () => {
  it("accepts the bare accounts.google.com issuer and an audience list", async () => {
    const token = await idTokenWith(stubNonce, {
      iss: "accounts.google.com",
      aud: ["other-client", CLIENT_ID],
    });
    const body = JSON.stringify({ access_token: "a", id_token: token });
    await expect(
      stubbedClient(stubGoogle(body)).exchangeCode(exchangeInput(stubAttempt, "c")),
    ).resolves.toMatchObject({
      subject: "109876543210",
    });
  });

  it("rejects an unknown issuer as invalid-id-token", async () => {
    const token = await idTokenWith(stubNonce, { iss: "https://evil.example" });
    const body = JSON.stringify({ id_token: token });
    const error = await captureError(
      stubbedClient(stubGoogle(body)).exchangeCode(exchangeInput(stubAttempt, "c")),
    );
    expect(error.reason).toBe("invalid-id-token");
  });

  it("reports email-unavailable when the ID token carries no email", async () => {
    const token = await idTokenWith(stubNonce, { email: undefined });
    const body = JSON.stringify({ id_token: token });
    const error = await captureError(
      stubbedClient(stubGoogle(body)).exchangeCode(exchangeInput(stubAttempt, "c")),
    );
    expect(error.reason).toBe("email-unavailable");
  });

  it("accepts the string form of email_verified", async () => {
    const token = await idTokenWith(stubNonce, { email_verified: "true" });
    const body = JSON.stringify({ id_token: token });
    await expect(
      stubbedClient(stubGoogle(body)).exchangeCode(exchangeInput(stubAttempt, "c")),
    ).resolves.toMatchObject({
      emailVerified: true,
    });
  });
});

describe("createGoogleClient.exchangeCode with failing upstream responses", () => {
  it("rejects a token response without an id_token as exchange-failed", async () => {
    const error = await captureError(
      stubbedClient(stubGoogle(JSON.stringify({ access_token: "a" }))).exchangeCode(
        exchangeInput(stubAttempt, "c"),
      ),
    );
    expect(error.reason).toBe("exchange-failed");
  });

  it("rejects a malformed ID token as invalid-id-token", async () => {
    const body = JSON.stringify({ id_token: "not-a-jwt" });
    const error = await captureError(
      stubbedClient(stubGoogle(body)).exchangeCode(exchangeInput(stubAttempt, "c")),
    );
    expect(error.reason).toBe("invalid-id-token");
  });

  it("rejects a non-JSON token response as exchange-failed", async () => {
    const error = await captureError(
      stubbedClient(stubGoogle("<html>")).exchangeCode(exchangeInput(stubAttempt, "c")),
    );
    expect(error.reason).toBe("exchange-failed");
  });

  it("rejects an HTTP error from the token endpoint as exchange-failed", async () => {
    const error = await captureError(
      stubbedClient(stubGoogle("{}", 500)).exchangeCode(exchangeInput(stubAttempt, "c")),
    );
    expect(error.reason).toBe("exchange-failed");
  });
});
