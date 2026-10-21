import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  AUTH_SESSION,
  AUTH_USER,
  PERSONAL_TOKEN,
  problemResponse,
  stubFetch,
} from "../../test/authFakes";
import type { StubCall } from "../../test/authFakes";
import { jsonResponse } from "../../test/fakes";
import { ApiError } from "../session/api/http";
import {
  createPersonalToken,
  currentUser,
  listPersonalTokens,
  listSessions,
  login,
  logout,
  requestPasswordReset,
  resetPassword,
  revokeOtherSessions,
  revokePersonalToken,
  signup,
  verifyEmail,
} from "./authApi";

const EMAIL = "ana@example.test";
const PASSWORD = "correct horse battery";
const TOKEN_SECRET = `apt_${"a".repeat(43)}`;

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The cookie is the only credential: the request must include it and must not carry an Authorization header. */
function expectCookieOnly(call: StubCall | undefined): void {
  expect(call?.init.credentials).toBe("include");
  expect(new Headers(call?.init.headers).has("authorization")).toBe(false);
}

describe("auth API request shape", () => {
  it("posts login as JSON with the cookie and no bearer token", async () => {
    const calls = stubFetch(() => jsonResponse(200, AUTH_USER));
    const user = await login({ email: EMAIL, password: PASSWORD });

    expect(user).toEqual(AUTH_USER);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: "/api/v1/auth/login",
      body: { email: EMAIL, password: PASSWORD },
    });
    expectCookieOnly(calls[0]);
  });

  it("posts signup and resolves on the 202 with no body", async () => {
    const calls = stubFetch(() => new Response(null, { status: 202 }));
    await expect(signup({ email: EMAIL, password: PASSWORD })).resolves.toBeUndefined();
    expect(calls[0]).toMatchObject({ method: "POST", url: "/api/v1/auth/signup" });
    expectCookieOnly(calls[0]);
  });

  it("posts logout and expects 204", async () => {
    const calls = stubFetch(() => new Response(null, { status: 204 }));
    await logout();
    expect(calls[0]).toMatchObject({ method: "POST", url: "/api/v1/auth/logout", body: undefined });
    expectCookieOnly(calls[0]);
  });

  it("reads the signed-in account from /auth/me", async () => {
    const calls = stubFetch(() => jsonResponse(200, AUTH_USER));
    await expect(currentUser()).resolves.toEqual(AUTH_USER);
    expect(calls[0]).toMatchObject({ method: "GET", url: "/api/v1/auth/me" });
    expectCookieOnly(calls[0]);
  });
});

describe("auth API request shape: passwords and email", () => {
  it("posts the forgot-password email and accepts the 202", async () => {
    const calls = stubFetch(() => new Response(null, { status: 202 }));
    await requestPasswordReset({ email: EMAIL });
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: "/api/v1/auth/password/forgot",
      body: { email: EMAIL },
    });
  });

  it("posts the new password with its reset token", async () => {
    const token = "t".repeat(43);
    const calls = stubFetch(() => new Response(null, { status: 204 }));
    await resetPassword({ password: PASSWORD, token });
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: "/api/v1/auth/password/reset",
      body: { password: PASSWORD, token },
    });
  });

  it("posts the email verification token", async () => {
    const token = "v".repeat(43);
    const calls = stubFetch(() => new Response(null, { status: 204 }));
    await verifyEmail({ token });
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: "/api/v1/auth/email/verify",
      body: { token },
    });
  });
});

describe("auth API request shape: sessions and personal tokens", () => {
  it("lists browser sessions as a validated array", async () => {
    const calls = stubFetch(() => jsonResponse(200, [AUTH_SESSION]));
    await expect(listSessions()).resolves.toEqual([AUTH_SESSION]);
    expect(calls[0]).toMatchObject({ method: "GET", url: "/api/v1/auth/sessions" });
  });

  it("revokes the other sessions with DELETE /auth/sessions", async () => {
    const calls = stubFetch(() => new Response(null, { status: 204 }));
    await revokeOtherSessions();
    expect(calls[0]).toMatchObject({ method: "DELETE", url: "/api/v1/auth/sessions" });
    expectCookieOnly(calls[0]);
  });

  it("lists personal token metadata", async () => {
    const calls = stubFetch(() => jsonResponse(200, [PERSONAL_TOKEN]));
    await expect(listPersonalTokens()).resolves.toEqual([PERSONAL_TOKEN]);
    expect(calls[0]).toMatchObject({ method: "GET", url: "/api/v1/auth/tokens" });
  });

  it("creates a personal token and returns the one-time secret with its record", async () => {
    const calls = stubFetch(() =>
      jsonResponse(201, { record: PERSONAL_TOKEN, token: TOKEN_SECRET }),
    );
    const created = await createPersonalToken({ name: "ci", scopes: ["read"], expiresInDays: 30 });

    expect(created.token).toBe(TOKEN_SECRET);
    expect(created.record).toEqual(PERSONAL_TOKEN);
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: "/api/v1/auth/tokens",
      body: { name: "ci", scopes: ["read"], expiresInDays: 30 },
    });
  });

  it("revokes a personal token by id in the query string", async () => {
    const calls = stubFetch(() => new Response(null, { status: 204 }));
    await revokePersonalToken(PERSONAL_TOKEN.id);
    expect(calls[0]).toMatchObject({
      method: "DELETE",
      url: `/api/v1/auth/tokens?id=${PERSONAL_TOKEN.id}`,
    });
  });

  it("rejects a success body that does not match the contract", async () => {
    stubFetch(() => jsonResponse(200, { id: "not-a-user" }));
    await expect(login({ email: EMAIL, password: PASSWORD })).rejects.toThrow(z.ZodError);
  });
});

describe("auth API problem mapping", () => {
  it("maps a 401 problem to an ApiError carrying the unauthorized code", async () => {
    stubFetch(() => problemResponse(401, "unauthorized"));
    const attempt = login({ email: EMAIL, password: "wrong password here" });
    await expect(attempt).rejects.toBeInstanceOf(ApiError);
    await expect(attempt).rejects.toMatchObject({
      status: 401,
      code: "unauthorized",
      retryAfterSeconds: null,
    });
  });

  it("maps a 429 problem with Retry-After to rate-limited and its seconds", async () => {
    stubFetch(() => problemResponse(429, "rate-limited", "45"));
    await expect(login({ email: EMAIL, password: PASSWORD })).rejects.toMatchObject({
      status: 429,
      code: "rate-limited",
      retryAfterSeconds: 45,
    });
  });

  it("maps a 422 problem to unprocessable on the reset call", async () => {
    stubFetch(() => problemResponse(422, "unprocessable"));
    await expect(
      resetPassword({ password: PASSWORD, token: "t".repeat(43) }),
    ).rejects.toMatchObject({
      status: 422,
      code: "unprocessable",
    });
  });

  it("leaves the code null when a failure is not a problem body", async () => {
    stubFetch(() => new Response("gateway down", { status: 502 }));
    await expect(currentUser()).rejects.toMatchObject({ status: 502, code: null });
  });
});
