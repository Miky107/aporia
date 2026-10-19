import { describe, expect, it } from "vitest";
import { createTestApp } from "../../test-support/fixtures.js";
import { bodyOf } from "../../test-support/scenario.js";
import { sendJson } from "../../test-support/http.js";

async function createThread(app: ReturnType<typeof createTestApp>["app"]): Promise<string> {
  const res = await sendJson(app, { method: "POST", path: "/v1/threads", body: { goal: "Curvas" } });
  return String(bodyOf(res).id);
}

describe("POST /v1/threads/:threadId/sessions", () => {
  it("starts a session and returns an absolute stream URL", async () => {
    const { app } = createTestApp();
    const threadId = await createThread(app);
    const res = await sendJson(app, { method: "POST", path: `/v1/threads/${threadId}/sessions` });
    expect(res.status).toBe(201);
    const body = bodyOf(res);
    expect(body.streamUrl).toBe(`http://localhost/v1/sessions/${String(body.sessionId)}/stream`);
  });

  it("rejects a non-uuid thread id", async () => {
    const { app } = createTestApp();
    const res = await sendJson(app, { method: "POST", path: "/v1/threads/abc/sessions" });
    expect(res.status).toBe(400);
  });

  it("returns 404 for a thread the caller does not own or that does not exist", async () => {
    const { app } = createTestApp();
    const res = await sendJson(app, {
      method: "POST",
      path: "/v1/threads/00000000-0000-4000-8000-0000000000ff/sessions",
    });
    expect(res.status).toBe(404);
  });
});
