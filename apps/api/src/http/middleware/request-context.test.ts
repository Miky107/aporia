import { describe, expect, it } from "vitest";
import { createTestApp } from "../../test-support/app.js";
import { sendJson } from "../../test-support/http.js";

describe("requestContext", () => {
  it("sets an x-request-id header on every response", async () => {
    const { app } = createTestApp();
    const res = await sendJson(app, { method: "GET", path: "/v1/threads" });
    expect(res.status).toBe(200);
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });
});
