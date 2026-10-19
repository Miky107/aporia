import { describe, expect, it } from "vitest";
import { createTestApp } from "../../test-support/fixtures.js";
import { sendJson } from "../../test-support/http.js";

describe("PUT /v1/settings/providers", () => {
  it("stores a provider credential and returns 204", async () => {
    const { app } = createTestApp();
    const res = await sendJson(app, {
      method: "PUT",
      path: "/v1/settings/providers",
      body: { provider: "anthropic", apiKey: "sk-test" },
    });
    expect(res.status).toBe(204);
  });

  it("accepts a base URL when it is a valid URL", async () => {
    const { app } = createTestApp();
    const res = await sendJson(app, {
      method: "PUT",
      path: "/v1/settings/providers",
      body: { provider: "custom", apiKey: "k", baseUrl: "https://llm.example.com/v1" },
    });
    expect(res.status).toBe(204);
  });

  it.each([
    ["a missing apiKey", { provider: "anthropic" }],
    ["an unknown provider", { provider: "acme", apiKey: "k" }],
    ["a base URL that is not a URL", { provider: "custom", apiKey: "k", baseUrl: "not a url" }],
  ])("rejects a body with %s", async (_label, body) => {
    const { app } = createTestApp();
    const res = await sendJson(app, { method: "PUT", path: "/v1/settings/providers", body });
    expect(res.status).toBe(400);
  });
});
