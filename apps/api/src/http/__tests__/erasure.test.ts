// ADR-025 over HTTP and through the erase.scope job: requests revoke sessions and personal access tokens, cancellation
// honours the grace period (a login alone does not cancel, ADR-041 decision c), ownership hides foreign erasures, and the
// job's logs and responses carry counts and tombstone ids only.
import { afterEach, describe, expect, it } from "vitest";
import { TEST_WEB_ORIGIN } from "../../test-support/app.js";
import { bodyOf, sendJson } from "../../test-support/http.js";
import { OWNER_LEARNER } from "../../test-support/tokens.js";
import {
  ACCOUNT_KEYS,
  browser,
  cookieFor,
  createThread,
  DAY_MS,
  FOREIGN_LEARNER,
  ownerIdOf,
  requestAccountErasure,
  requestErasure,
  setup,
  shutdownApps,
  THREAD_KEYS,
} from "./erasure.harness.js";

afterEach(shutdownApps);

describe("POST /v1/me/erase", () => {
  it("answers 202 with the tombstone fields and no account identifiers", async () => {
    const testApp = setup();
    const ownerId = await ownerIdOf(testApp);
    const res = await requestErasure(testApp, await cookieFor(testApp), { scope: "account" });
    expect(res.status).toBe(202);
    const body = bodyOf(res);
    expect(Object.keys(body).sort()).toEqual(ACCOUNT_KEYS);
    expect(body).toMatchObject({ scope: "account", status: "pending", completedAt: null });
    expect(
      new Date(String(body["graceUntil"])).getTime() -
        new Date(String(body["requestedAt"])).getTime(),
    ).toBe(DAY_MS);
    expect(JSON.stringify(body)).not.toContain(OWNER_LEARNER);
    expect(JSON.stringify(body)).not.toContain(ownerId);
  });

  it("revokes the account's browser sessions at request time", async () => {
    const testApp = setup();
    const cookie = await cookieFor(testApp);
    const before = await sendJson(testApp.app, {
      method: "GET",
      path: "/v1/threads",
      anonymous: true,
      headers: browser(cookie),
    });
    expect(before.status).toBe(200);
    await requestErasure(testApp, cookie, { scope: "account" });
    const after = await sendJson(testApp.app, {
      method: "GET",
      path: "/v1/threads",
      anonymous: true,
      headers: browser(cookie),
    });
    expect(after.status).toBe(401);
  });
});

describe("POST /v1/me/erase token revocation and refusals", () => {
  it("revokes the account's personal access tokens at request time", async () => {
    const testApp = setup();
    const cookie = await cookieFor(testApp);
    const before = await sendJson(testApp.app, { method: "GET", path: "/v1/threads" });
    expect(before.status).toBe(200);
    await requestErasure(testApp, cookie, { scope: "account" });
    const after = await sendJson(testApp.app, { method: "GET", path: "/v1/threads" });
    expect(after.status).toBe(401);
  });

  it("answers 409 to a second pending account erasure", async () => {
    const testApp = setup();
    await requestAccountErasure(testApp);
    const second = await requestErasure(testApp, await cookieFor(testApp), { scope: "account" });
    expect(second.status).toBe(409);
  });

  it("refuses a personal access token and an anonymous caller", async () => {
    const testApp = setup();
    const withToken = await sendJson(testApp.app, {
      method: "POST",
      path: "/v1/me/erase",
      body: { scope: "account" },
    });
    expect(withToken.status).toBe(403);
    const anonymous = await sendJson(testApp.app, {
      method: "POST",
      path: "/v1/me/erase",
      body: { scope: "account" },
      anonymous: true,
      headers: { origin: TEST_WEB_ORIGIN },
    });
    expect(anonymous.status).toBe(401);
  });
});

describe("POST /v1/me/erase for a thread", () => {
  it("thread scope keeps the account signed in and leaves the other threads alone", async () => {
    const testApp = setup();
    const target = await createThread(testApp);
    const other = await createThread(testApp);
    const cookie = await cookieFor(testApp);
    const res = await requestErasure(testApp, cookie, { scope: "thread", threadId: target });
    expect(res.status).toBe(202);
    expect(Object.keys(bodyOf(res)).sort()).toEqual(THREAD_KEYS);
    expect(bodyOf(res)).toMatchObject({ scope: "thread", threadId: target, status: "pending" });
    const stillSigned = await sendJson(testApp.app, {
      method: "GET",
      path: "/v1/threads",
      anonymous: true,
      headers: browser(cookie),
    });
    expect(stillSigned.status).toBe(200);
    const kept = await sendJson(testApp.app, { method: "GET", path: `/v1/threads/${other}` });
    expect(kept.status).toBe(200);
  });

  it("answers 404 for a thread the account does not own", async () => {
    const testApp = setup();
    const foreignThread = await createThread(testApp, FOREIGN_LEARNER);
    const res = await requestErasure(testApp, await cookieFor(testApp), {
      scope: "thread",
      threadId: foreignThread,
    });
    expect(res.status).toBe(404);
  });
});
