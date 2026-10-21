import { afterEach, describe, expect, it } from "vitest";
import { createTestApp, TEST_WEB_ORIGIN, type TestApp } from "../../test-support/app.js";
import { sendJson } from "../../test-support/http.js";

let current: TestApp | undefined;
afterEach(async () => {
  await current?.root.shutdown();
  current = undefined;
});

const PATH = "/v1/me/consents";

describe("consents routes", () => {
  it("lists nothing until the learner answers a purpose", async () => {
    current = createTestApp();
    const res = await sendJson(current.app, { method: "GET", path: PATH });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], policyVersion: 1 });
  });

  it("records a grant and lists the state it produced", async () => {
    current = createTestApp();
    const put = await sendJson(current.app, {
      method: "PUT",
      path: PATH,
      body: { purpose: "trace_content", granted: true, policyVersion: 1 },
    });
    expect(put.status).toBe(200);
    expect(put.body).toMatchObject({ purpose: "trace_content", granted: true, policyVersion: 1 });
    const list = await sendJson(current.app, { method: "GET", path: PATH });
    expect(list.body).toEqual({ items: [put.body], policyVersion: 1 });
  });

  it("refuses a policy version this server does not know as a bad request", async () => {
    current = createTestApp();
    const res = await sendJson(current.app, {
      method: "PUT",
      path: PATH,
      body: { purpose: "trace_content", granted: true, policyVersion: 2 },
    });
    expect(res.status).toBe(400);
    expect(res.contentType).toContain("application/problem+json");
  });

  it("rejects a purpose outside the ADR-025 set", async () => {
    current = createTestApp();
    const res = await sendJson(current.app, {
      method: "PUT",
      path: PATH,
      body: { purpose: "marketing", granted: true, policyVersion: 1 },
    });
    expect(res.status).toBe(400);
  });

  it("requires a signed-in learner", async () => {
    current = createTestApp();
    expect(
      (await sendJson(current.app, { method: "GET", path: PATH, anonymous: true })).status,
    ).toBe(401);
    const put = await sendJson(current.app, {
      method: "PUT",
      path: PATH,
      anonymous: true,
      headers: { origin: TEST_WEB_ORIGIN },
      body: {},
    });
    expect(put.status).toBe(401);
  });
});
