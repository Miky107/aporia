import { describe, expect, it } from "vitest";
import { createTestApp } from "../../test-support/fixtures.js";
import { sendJson } from "../../test-support/http.js";

describe("bearerAuth", () => {
  it.each([
    ["no authorization header", undefined],
    ["a non-bearer scheme", "Basic dXNlcjpwYXNz"],
    ["a bearer prefix without a token", "Bearer "],
  ])("answers 401 problem+json for %s", async (_label, authorization) => {
    const { app } = createTestApp();
    const headers = authorization === undefined ? {} : { authorization };
    const res = await app.request("/v1/threads", { headers });
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    const body = (await res.json()) as { type: string };
    expect(body.type).toMatch(/\/unauthorized$/u);
  });

  it("lets a bearer token through", async () => {
    const { app } = createTestApp();
    const res = await sendJson(app, { method: "GET", path: "/v1/threads" });
    expect(res.status).toBe(200);
  });
});
