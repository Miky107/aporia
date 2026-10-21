import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AUTH_USER, problemResponse, stubFetch } from "../../test/authFakes";
import { jsonResponse } from "../../test/fakes";
import { ApiError } from "../session/api/http";
import { authStore } from "./useAuth";

const CREDENTIALS = { email: "ana@example.test", password: "correct horse battery" };

beforeEach(() => {
  authStore.setState({ status: "unknown", user: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("refresh", () => {
  it("starts unknown with no account", () => {
    expect(authStore.getState()).toMatchObject({ status: "unknown", user: null });
  });

  it("becomes signed in with the account the API reports", async () => {
    stubFetch(() => jsonResponse(200, AUTH_USER));
    await authStore.getState().refresh();
    expect(authStore.getState()).toMatchObject({ status: "signedIn", user: AUTH_USER });
  });

  it("becomes signed out on a 401", async () => {
    stubFetch(() => problemResponse(401, "unauthorized"));
    await authStore.getState().refresh();
    expect(authStore.getState()).toMatchObject({ status: "signedOut", user: null });
  });

  it("asks again when the API is busy instead of signing the learner out", async () => {
    vi.useFakeTimers();
    let calls = 0;
    stubFetch(() => {
      calls += 1;
      return calls === 1 ? problemResponse(429, "rate-limited") : jsonResponse(200, AUTH_USER);
    });
    const done = authStore.getState().refresh();
    await vi.advanceTimersByTimeAsync(5000);
    await done;
    vi.useRealTimers();
    expect(calls).toBe(2);
    expect(authStore.getState()).toMatchObject({ status: "signedIn", user: AUTH_USER });
  });

  it("fails closed to signed out when the API cannot be reached", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    await authStore.getState().refresh();
    expect(authStore.getState()).toMatchObject({ status: "signedOut", user: null });
  });
});

describe("signIn", () => {
  it("posts the credentials and becomes signed in with the returned account", async () => {
    const calls = stubFetch(() => jsonResponse(200, AUTH_USER));
    await authStore.getState().signIn(CREDENTIALS);

    expect(calls[0]).toMatchObject({
      method: "POST",
      url: "/api/v1/auth/login",
      body: CREDENTIALS,
    });
    expect(authStore.getState()).toMatchObject({ status: "signedIn", user: AUTH_USER });
  });

  it("rejects with the API error and keeps the signed-out state on a 401", async () => {
    authStore.setState({ status: "signedOut", user: null });
    stubFetch(() => problemResponse(401, "unauthorized"));

    const attempt = authStore.getState().signIn(CREDENTIALS);
    await expect(attempt).rejects.toBeInstanceOf(ApiError);
    await expect(attempt).rejects.toMatchObject({ status: 401, code: "unauthorized" });
    expect(authStore.getState()).toMatchObject({ status: "signedOut", user: null });
  });

  it("leaves an unknown session status unknown when a rate-limited sign-in fails", async () => {
    stubFetch(() => problemResponse(429, "rate-limited", "10"));
    await expect(authStore.getState().signIn(CREDENTIALS)).rejects.toMatchObject({
      code: "rate-limited",
    });
    expect(authStore.getState().status).toBe("unknown");
  });
});

describe("signOut", () => {
  it("posts logout and becomes signed out without a user", async () => {
    authStore.setState({ status: "signedIn", user: AUTH_USER });
    const calls = stubFetch(() => new Response(null, { status: 204 }));

    await authStore.getState().signOut();

    expect(calls[0]).toMatchObject({ method: "POST", url: "/api/v1/auth/logout" });
    expect(authStore.getState()).toMatchObject({ status: "signedOut", user: null });
  });

  it("still ends the local session when the logout call fails", async () => {
    authStore.setState({ status: "signedIn", user: AUTH_USER });
    stubFetch(() => new Response("gateway down", { status: 502 }));

    await authStore.getState().signOut();

    expect(authStore.getState()).toMatchObject({ status: "signedOut", user: null });
  });
});
