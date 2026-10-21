import { afterEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { authorizationFor, bodyOf, sendJson } from "../../test-support/http.js";

let current: TestApp | undefined;
afterEach(async () => {
  await current?.root.shutdown();
  current = undefined;
});

/** The app-wide text cap (GUARDRAILS.input.maxBodyBytes) is about 16 KB; this body is well above it and well below 25 MiB. */
const ABOVE_TEXT_CAP = "Lorem ipsum dolor sit amet. ".repeat(1_000);

describe("body caps for materials", () => {
  it("lets a raw upload above the text cap through to the upload service (ADR-042)", async () => {
    const { app } = (current = createTestApp());
    const authorization = await authorizationFor(app, {});
    const res = await app.request("/v1/materials", {
      method: "POST",
      headers: {
        authorization: authorization ?? "",
        "content-type": "text/plain",
        "x-filename": "notas.txt",
      },
      body: ABOVE_TEXT_CAP,
    });
    expect(res.status).toBe(202);
  });

  it("keeps the text cap on the JSON intake routes", async () => {
    const { app } = (current = createTestApp());
    const res = await sendJson(app, {
      method: "POST",
      path: "/v1/materials/url",
      rawBody: JSON.stringify({ url: "https://example.com/" + "a".repeat(20_000) }),
    });
    expect(res.status).toBe(413);
    expect(bodyOf(res).status).toBe(413);
  });
});
