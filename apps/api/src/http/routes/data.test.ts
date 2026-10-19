import { describe, expect, it } from "vitest";
import { createTestApp } from "../../test-support/fixtures.js";
import { sendJson } from "../../test-support/http.js";

const THREAD_ID = "00000000-0000-4000-8000-0000000000aa";

describe("data routes", () => {
  it("accepts an export request with 202", async () => {
    const { app } = createTestApp();
    expect((await sendJson(app, { method: "POST", path: "/v1/me/export" })).status).toBe(202);
  });

  it.each([
    ["an account erasure", { scope: "account" }],
    ["a thread erasure", { scope: "thread", threadId: THREAD_ID }],
  ])("accepts %s with 202", async (_label, body) => {
    const { app } = createTestApp();
    expect((await sendJson(app, { method: "POST", path: "/v1/me/erase", body })).status).toBe(202);
  });

  it.each([
    ["a thread scope without threadId", { scope: "thread" }],
    ["an unknown scope", { scope: "everything" }],
    ["a non-uuid threadId", { scope: "thread", threadId: "x" }],
  ])("rejects an erasure with %s", async (_label, body) => {
    const { app } = createTestApp();
    expect((await sendJson(app, { method: "POST", path: "/v1/me/erase", body })).status).toBe(400);
  });

  it("rejects an erasure without a body", async () => {
    const { app } = createTestApp();
    expect((await sendJson(app, { method: "POST", path: "/v1/me/erase" })).status).toBe(400);
  });

  it("lists consents as an empty array in phase 0", async () => {
    const { app } = createTestApp();
    expect(await sendJson(app, { method: "GET", path: "/v1/me/consents" })).toMatchObject({ status: 200, body: [] });
  });
});
