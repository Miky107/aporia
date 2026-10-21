// The account, session, personal-token and OAuth routes over HTTP on the composed app (ADR-037). Browser calls send the
// web origin, as a browser does on unsafe requests; bearer calls send the token instead of a cookie.
import { afterEach, describe, expect, it } from "vitest";
import {
  createTestApp,
  TEST_WEB_ORIGIN,
  type TestApp,
  type TestAppOptions,
} from "../../test-support/app.js";
import { createFakeIdp, type FakeIdp } from "../../test-support/fake-idp.js";
import { bodyOf, sendJson, type JsonResult } from "../../test-support/http.js";
import { openStream, type OpenStream } from "../../test-support/sse.js";
import { TEST_PASSWORD } from "../../test-support/tokens.js";

const SESSION = "__Host-aporia_session";
const OAUTH_COOKIE = "__Host-aporia_oauth";
const EMAIL = "ada@example.test";
const NEW_PASSWORD = "a-brand-new-passphrase";
const FROM_WEB = { origin: TEST_WEB_ORIGIN };
const OAUTH_ENV = {
  APORIA_GOOGLE_CLIENT_ID: "google-client-id",
  APORIA_GOOGLE_CLIENT_SECRET: "google-client-secret",
  APORIA_GITHUB_CLIENT_ID: "github-client-id",
  APORIA_GITHUB_CLIENT_SECRET: "github-client-secret",
};

const apps: TestApp[] = [];
const streams: OpenStream[] = [];

function boot(options?: TestAppOptions): TestApp {
  const app = createTestApp(options);
  apps.push(app);
  return app;
}

afterEach(async () => {
  for (const stream of streams.splice(0)) stream.close();
  for (const app of apps.splice(0)) await app.root.shutdown();
});

/** Calls an auth route with no bearer token, from the web origin. */
function anon(app: TestApp, method: string, path: string, body?: unknown): Promise<JsonResult> {
  return sendJson(app.app, { method, path, body, anonymous: true, headers: FROM_WEB });
}

/** The token from the most recent link mailed to `to`: a verification or reset link. */
function mailedToken(app: TestApp, to: string): string {
  const token = /token=([\w-]+)/u.exec(app.email.lastTo(to)?.text ?? "")?.[1];
  if (token === undefined) throw new Error(`no link mailed to ${to}`);
  return token;
}

function signIn(
  app: TestApp,
  email: string,
  password: string = TEST_PASSWORD,
): Promise<JsonResult> {
  return anon(app, "POST", "/v1/auth/login", { email, password });
}

/** The name=value pair of the Set-Cookie line for `name`, ready to send as a Cookie header. */
function cookieFrom(result: JsonResult, name: string): string {
  const line = result.headers.getSetCookie().find((value) => value.startsWith(`${name}=`));
  if (line === undefined) throw new Error(`no ${name} cookie was set`);
  return line.split(";")[0] ?? "";
}

/** A browser call: the cookie plus the origin a browser sends on unsafe requests. */
function asBrowser(cookie: string): {
  readonly anonymous: true;
  readonly headers: Record<string, string>;
} {
  return { anonymous: true, headers: { ...FROM_WEB, cookie } };
}

/** Signs up, verifies through the mailed link, and signs in. Returns the session cookie pair. */
async function sessionCookieOf(app: TestApp, email: string): Promise<string> {
  await anon(app, "POST", "/v1/auth/signup", { email, password: TEST_PASSWORD });
  await anon(app, "POST", "/v1/auth/email/verify", { token: mailedToken(app, email) });
  return cookieFrom(await signIn(app, email), SESSION);
}

describe("signup and verification", () => {
  it("answers signup with 202 and mails a verification link", async () => {
    const app = boot();
    const res = await anon(app, "POST", "/v1/auth/signup", {
      email: EMAIL,
      password: TEST_PASSWORD,
    });
    expect(res.status).toBe(202);
    expect(app.email.lastTo(EMAIL)?.text).toContain(`${TEST_WEB_ORIGIN}/verify?token=`);
  });

  it("answers verification with 204 once and 422 for a reused link", async () => {
    const app = boot();
    await anon(app, "POST", "/v1/auth/signup", { email: EMAIL, password: TEST_PASSWORD });
    const token = mailedToken(app, EMAIL);
    expect((await anon(app, "POST", "/v1/auth/email/verify", { token })).status).toBe(204);
    const again = await anon(app, "POST", "/v1/auth/email/verify", { token });
    expect(again.status).toBe(422);
    expect(bodyOf(again).type).toContain("invalid-token");
  });

  it("answers a password under the schema minimum with 400 and a password the policy rejects with 422", async () => {
    const app = boot();
    const short = await anon(app, "POST", "/v1/auth/signup", {
      email: EMAIL,
      password: "short-pass",
    });
    expect(short.status).toBe(400);
    const learner = await anon(app, "POST", "/v1/auth/signup", {
      email: "learner@example.test",
      password: "learner-password-1",
    });
    expect(learner.status).toBe(422);
    expect(bodyOf(learner).type).toContain("weak-password");
  });
});

describe("verification resend", () => {
  it("answers 202 for known and unknown addresses and mails only the unverified account", async () => {
    const app = boot();
    await anon(app, "POST", "/v1/auth/signup", { email: EMAIL, password: TEST_PASSWORD });
    const first = mailedToken(app, EMAIL);
    expect((await anon(app, "POST", "/v1/auth/email/resend", { email: EMAIL })).status).toBe(202);
    const fresh = mailedToken(app, EMAIL);
    expect(fresh).not.toBe(first);
    expect(
      (await anon(app, "POST", "/v1/auth/email/resend", { email: "nobody@example.test" })).status,
    ).toBe(202);
    expect(app.email.lastTo("nobody@example.test")).toBeUndefined();
    expect((await anon(app, "POST", "/v1/auth/email/verify", { token: fresh })).status).toBe(204);
    expect((await signIn(app, EMAIL)).status).toBe(200);
  });

  it("is rate limited per client like the other public auth routes", async () => {
    const app = boot();
    for (let attempt = 0; attempt < 20; attempt += 1) {
      expect(
        (await anon(app, "POST", "/v1/auth/email/resend", { email: "nobody@example.test" })).status,
      ).toBe(202);
    }
    expect(
      (await anon(app, "POST", "/v1/auth/email/resend", { email: "nobody@example.test" })).status,
    ).toBe(429);
  });
});

describe("sessions", () => {
  it("sets the session cookie with the hardened attributes on login", async () => {
    const app = boot();
    await anon(app, "POST", "/v1/auth/signup", { email: EMAIL, password: TEST_PASSWORD });
    await anon(app, "POST", "/v1/auth/email/verify", { token: mailedToken(app, EMAIL) });
    const res = await signIn(app, EMAIL);
    expect(res.status).toBe(200);
    expect(bodyOf(res)).toMatchObject({ email: EMAIL, emailVerified: true });
    const line = res.headers.getSetCookie().find((value) => value.startsWith(`${SESSION}=`)) ?? "";
    expect(line).toMatch(/^__Host-aporia_session=aps_/u);
    for (const attribute of ["Path=/", "HttpOnly", "Secure", "SameSite=Lax", "Max-Age="])
      expect(line).toContain(attribute);
    expect(line).not.toContain("Domain");
  });

  it("answers /me for the session cookie and 401 with a Bearer challenge for anonymous callers", async () => {
    const app = boot();
    const cookie = await sessionCookieOf(app, EMAIL);
    const me = await sendJson(app.app, {
      method: "GET",
      path: "/v1/auth/me",
      ...asBrowser(cookie),
    });
    expect(me.status).toBe(200);
    expect(bodyOf(me)).toMatchObject({ email: EMAIL });
    const anonymous = await sendJson(app.app, {
      method: "GET",
      path: "/v1/auth/me",
      anonymous: true,
    });
    expect(anonymous.status).toBe(401);
    expect(anonymous.headers.get("www-authenticate")).toContain("Bearer");
  });
});

describe("session end and origin checks", () => {
  it("logout ends the session on the server, not only in the browser", async () => {
    const app = boot();
    const cookie = await sessionCookieOf(app, EMAIL);
    const out = await sendJson(app.app, {
      method: "POST",
      path: "/v1/auth/logout",
      ...asBrowser(cookie),
    });
    expect(out.status).toBe(204);
    expect(out.headers.getSetCookie().join(";")).toContain(`${SESSION}=;`);
    const after = await sendJson(app.app, {
      method: "GET",
      path: "/v1/auth/me",
      ...asBrowser(cookie),
    });
    expect(after.status).toBe(401);
  });

  it("refuses a cookie-authenticated unsafe request without an allowed origin", async () => {
    const app = boot();
    const cookie = await sessionCookieOf(app, EMAIL);
    const noOrigin = await sendJson(app.app, {
      method: "POST",
      path: "/v1/auth/logout",
      anonymous: true,
      headers: { cookie },
    });
    expect(noOrigin.status).toBe(403);
    expect(bodyOf(noOrigin).type).toContain("csrf-origin-rejected");
    const foreign = await sendJson(app.app, {
      method: "POST",
      path: "/v1/auth/logout",
      anonymous: true,
      headers: { cookie, origin: "https://evil.example" },
    });
    expect(foreign.status).toBe(403);
    expect(
      (await sendJson(app.app, { method: "GET", path: "/v1/auth/me", ...asBrowser(cookie) }))
        .status,
    ).toBe(200);
  });
});

describe("sign-in outcomes", () => {
  it("refuses sign-in for an unverified account with email-not-verified", async () => {
    const app = boot();
    await anon(app, "POST", "/v1/auth/signup", { email: EMAIL, password: TEST_PASSWORD });
    const res = await signIn(app, EMAIL);
    expect(res.status).toBe(401);
    expect(bodyOf(res).type).toContain("email-not-verified");
  });

  it("answers a wrong password with invalid-credentials", async () => {
    const app = boot();
    await sessionCookieOf(app, EMAIL);
    const res = await signIn(app, EMAIL, "not-the-password-1");
    expect(res.status).toBe(401);
    expect(bodyOf(res).type).toContain("invalid-credentials");
  });
});

describe("personal access tokens", () => {
  it("refuses a personal access token on a session-only route with session-required", async () => {
    const app = boot();
    const res = await sendJson(app.app, {
      method: "POST",
      path: "/v1/auth/tokens",
      body: { name: "from-token", scopes: ["read"] },
    });
    expect(res.status).toBe(403);
    expect(bodyOf(res).type).toContain("session-required");
  });

  it("creates a token, uses it as a bearer, and revokes it by id", async () => {
    const app = boot();
    const cookie = await sessionCookieOf(app, EMAIL);
    const created = await sendJson(app.app, {
      method: "POST",
      path: "/v1/auth/tokens",
      body: { name: "laptop", scopes: ["read"] },
      ...asBrowser(cookie),
    });
    expect(created.status).toBe(201);
    const token = String(bodyOf(created).token);
    expect(token).toMatch(/^apt_/u);
    const id = String((bodyOf(created).record as Record<string, unknown>)["id"]);
    expect((await sendJson(app.app, { method: "GET", path: "/v1/auth/me", token })).status).toBe(
      200,
    );
    const revoked = await sendJson(app.app, {
      method: "DELETE",
      path: `/v1/auth/tokens?id=${id}`,
      ...asBrowser(cookie),
    });
    expect(revoked.status).toBe(204);
    expect((await sendJson(app.app, { method: "GET", path: "/v1/auth/me", token })).status).toBe(
      401,
    );
  });
});

describe("password reset", () => {
  it("ends every session and makes the old password stop working", async () => {
    const app = boot();
    const cookie = await sessionCookieOf(app, EMAIL);
    expect((await anon(app, "POST", "/v1/auth/password/forgot", { email: EMAIL })).status).toBe(
      202,
    );
    const token = mailedToken(app, EMAIL);
    const reset = await anon(app, "POST", "/v1/auth/password/reset", {
      token,
      password: NEW_PASSWORD,
    });
    expect(reset.status).toBe(204);
    expect(reset.headers.getSetCookie().join(";")).toContain(`${SESSION}=;`);
    expect(
      (await sendJson(app.app, { method: "GET", path: "/v1/auth/me", ...asBrowser(cookie) }))
        .status,
    ).toBe(401);
    expect((await signIn(app, EMAIL, TEST_PASSWORD)).status).toBe(401);
    expect((await signIn(app, EMAIL, NEW_PASSWORD)).status).toBe(200);
  });
});

describe("lockout and public rate limits", () => {
  it("locks sign-in after five failures and refuses the right password while locked", async () => {
    const app = boot();
    await sessionCookieOf(app, EMAIL);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await signIn(app, EMAIL, "wrong-password-value")).status).toBe(401);
    }
    const locked = await signIn(app, EMAIL, TEST_PASSWORD);
    expect(locked.status).toBe(429);
    expect(bodyOf(locked).type).toContain("rate-limited");
    expect(Number(locked.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("answers 429 after twenty public auth requests in one minute", async () => {
    const app = boot();
    for (let attempt = 0; attempt < 20; attempt += 1) {
      expect(
        (await anon(app, "POST", "/v1/auth/password/forgot", { email: "nobody@example.test" }))
          .status,
      ).toBe(202);
    }
    expect(
      (await anon(app, "POST", "/v1/auth/password/forgot", { email: "nobody@example.test" }))
        .status,
    ).toBe(429);
  });
});

describe("cookie-authenticated event stream", () => {
  it("opens the stream with the session cookie and no bearer token, and refuses it without one", async () => {
    const app = boot();
    const cookie = await sessionCookieOf(app, EMAIL);
    const thread = await sendJson(app.app, {
      method: "POST",
      path: "/v1/threads",
      body: { goal: "Understand f(x)" },
      ...asBrowser(cookie),
    });
    const threadId = String(bodyOf(thread).id);
    const session = await sendJson(app.app, {
      method: "POST",
      path: `/v1/threads/${threadId}/sessions`,
      ...asBrowser(cookie),
    });
    const path = `/v1/sessions/${String(bodyOf(session).sessionId)}/stream`;

    const stream = await openStream(app.app, { path, anonymous: true, headers: { cookie } });
    streams.push(stream);
    expect(stream.status).toBe(200);
    const frames = await stream.waitFor((read) => read.length > 0, 500);
    expect(frames[0]).toEqual({ comment: "open" });

    const denied = await openStream(app.app, { path, anonymous: true });
    streams.push(denied);
    expect(denied.status).toBe(401);
  });
});

function bootWithProviders(idp: FakeIdp): TestApp {
  return boot({ env: OAUTH_ENV, oauthFetch: idp.fetch });
}

function startAt(app: TestApp, provider: "google" | "github", query = ""): Promise<JsonResult> {
  return sendJson(app.app, {
    method: "GET",
    path: `/v1/auth/oauth/${provider}/start${query}`,
    anonymous: true,
  });
}

describe("OAuth start", () => {
  it("redirects to Google with PKCE, state and nonce, and seals the transaction in a cookie", async () => {
    const app = bootWithProviders(createFakeIdp());
    const res = await startAt(app, "google", "?next=/scenes");
    expect(res.status).toBe(302);
    const target = new URL(res.headers.get("location") ?? "");
    expect(`${target.origin}${target.pathname}`).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    expect(target.searchParams.get("code_challenge_method")).toBe("S256");
    expect(target.searchParams.get("state")).toBeTruthy();
    expect(target.searchParams.get("nonce")).toBeTruthy();
    expect(cookieFrom(res, OAUTH_COOKIE)).toMatch(/^__Host-aporia_oauth=v1\./u);
  });

  it("redirects to GitHub when it is configured", async () => {
    const app = bootWithProviders(createFakeIdp());
    const res = await startAt(app, "github");
    expect(res.status).toBe(302);
    expect(new URL(res.headers.get("location") ?? "").origin).toBe("https://github.com");
  });
});

describe("OAuth callback", () => {
  it("finishes sign-in through the provider, sets the session, and lands on the sanitized next path", async () => {
    const idp = createFakeIdp();
    const app = bootWithProviders(idp);
    const started = await startAt(app, "google", "?next=/scenes");
    const target = new URL(started.headers.get("location") ?? "");
    const state = target.searchParams.get("state") ?? "";
    const code = idp.issueCode({
      provider: "google",
      subject: "google-subject-ada",
      email: EMAIL,
      emailVerified: true,
      displayName: "Ada",
      nonce: target.searchParams.get("nonce") ?? "",
      codeChallenge: target.searchParams.get("code_challenge") ?? "",
      redirectUri: target.searchParams.get("redirect_uri") ?? "",
      clientId: target.searchParams.get("client_id") ?? "",
    });
    const done = await sendJson(app.app, {
      method: "GET",
      path: `/v1/auth/oauth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`,
      anonymous: true,
      headers: { cookie: cookieFrom(started, OAUTH_COOKIE) },
    });
    expect(done.status).toBe(302);
    expect(done.headers.get("location")).toBe(`${TEST_WEB_ORIGIN}/scenes`);
    expect(done.headers.getSetCookie().join(";")).toContain(`${OAUTH_COOKIE}=;`);
    const me = await sendJson(app.app, {
      method: "GET",
      path: "/v1/auth/me",
      ...asBrowser(cookieFrom(done, SESSION)),
    });
    expect(bodyOf(me)).toMatchObject({ email: EMAIL, emailVerified: true });
  });
});

describe("OAuth refusals", () => {
  it("refuses a callback whose state does not match the sealed transaction", async () => {
    const app = bootWithProviders(createFakeIdp());
    const started = await startAt(app, "google");
    const res = await sendJson(app.app, {
      method: "GET",
      path: "/v1/auth/oauth/google/callback?code=anything&state=not-the-state",
      anonymous: true,
      headers: { cookie: cookieFrom(started, OAUTH_COOKIE) },
    });
    expect(res.status).toBe(400);
    expect(bodyOf(res).type).toContain("oauth-failed");
    expect(res.headers.getSetCookie().join(";")).not.toContain(`${SESSION}=aps_`);
  });

  it("refuses a provider account whose email the provider has not verified", async () => {
    const idp = createFakeIdp();
    const app = bootWithProviders(idp);
    const started = await startAt(app, "google");
    const target = new URL(started.headers.get("location") ?? "");
    const code = idp.issueCode({
      provider: "google",
      subject: "google-subject-unverified",
      email: EMAIL,
      emailVerified: false,
      nonce: target.searchParams.get("nonce") ?? "",
      codeChallenge: target.searchParams.get("code_challenge") ?? "",
      redirectUri: target.searchParams.get("redirect_uri") ?? "",
      clientId: target.searchParams.get("client_id") ?? "",
    });
    const res = await sendJson(app.app, {
      method: "GET",
      path: `/v1/auth/oauth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(target.searchParams.get("state") ?? "")}`,
      anonymous: true,
      headers: { cookie: cookieFrom(started, OAUTH_COOKIE) },
    });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain("email-unverified");
  });

  it("answers 404 for a provider that is not configured", async () => {
    const app = boot();
    const res = await startAt(app, "google");
    expect(res.status).toBe(404);
    expect(bodyOf(res).type).toContain("oauth-not-configured");
  });
});
