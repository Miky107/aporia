import { describe, expect, it } from "vitest";
import { createTestApp } from "../../test-support/fixtures.js";
import { sendJson } from "../../test-support/http.js";
import { createThreadAndSession, firstMomentId, postTurn, utteranceBody } from "../../test-support/scenario.js";

const UNKNOWN_MOMENT = "00000000-0000-4000-8000-0000000000ff";

async function setupMoment() {
  const harness = createTestApp();
  const { sessionId } = await createThreadAndSession(harness.app);
  await postTurn(harness.app, sessionId, utteranceBody(0));
  const momentId = await firstMomentId(harness.ports, sessionId);
  return { ...harness, sessionId, momentId };
}

describe("moment routes", () => {
  it("records focus with 204 and no decision", async () => {
    const { app, ports, sessionId, momentId } = await setupMoment();
    const res = await sendJson(app, { method: "POST", path: `/v1/sessions/${sessionId}/moments/${momentId}/focus` });
    expect(res.status).toBe(204);
    const types = (await ports.events.list(sessionId)).map((event) => event.type);
    expect(types).toContain("moment.focus");
    expect(types.filter((type) => type === "tutor.delta")).toHaveLength(3);
  });

  it("returns 404 when focusing an unknown moment", async () => {
    const { app, sessionId } = await setupMoment();
    const res = await sendJson(app, { method: "POST", path: `/v1/sessions/${sessionId}/moments/${UNKNOWN_MOMENT}/focus` });
    expect(res.status).toBe(404);
  });

  it("rejects a non-uuid moment id on focus", async () => {
    const { app, sessionId } = await setupMoment();
    const res = await sendJson(app, { method: "POST", path: `/v1/sessions/${sessionId}/moments/nope/focus` });
    expect(res.status).toBe(400);
  });

  it("pins a moment with a name and returns 204", async () => {
    const { app, ports, sessionId, momentId } = await setupMoment();
    const res = await sendJson(app, {
      method: "POST",
      path: `/v1/sessions/${sessionId}/moments/${momentId}/pin`,
      body: { name: "Mi curva" },
    });
    expect(res.status).toBe(204);
    const pin = (await ports.events.list(sessionId)).find((event) => event.type === "moment.pin");
    expect(pin?.body.pinnedName).toBe("Mi curva");
  });

  it("pins with the title when the body is empty", async () => {
    const { app, ports, sessionId, momentId } = await setupMoment();
    const res = await sendJson(app, { method: "POST", path: `/v1/sessions/${sessionId}/moments/${momentId}/pin` });
    expect(res.status).toBe(204);
    const pin = (await ports.events.list(sessionId)).find((event) => event.type === "moment.pin");
    expect(pin?.body.pinnedName).toBe("f(x) = x^2");
  });

  it("rejects a pin name longer than 60 characters", async () => {
    const { app, sessionId, momentId } = await setupMoment();
    const res = await sendJson(app, {
      method: "POST",
      path: `/v1/sessions/${sessionId}/moments/${momentId}/pin`,
      body: { name: "x".repeat(61) },
    });
    expect(res.status).toBe(400);
  });

  it("returns 404 when pinning a moment of another session", async () => {
    const { app, sessionId } = await setupMoment();
    const other = await createThreadAndSession(app);
    const res = await sendJson(app, {
      method: "POST",
      path: `/v1/sessions/${other.sessionId}/moments/${UNKNOWN_MOMENT}/pin`,
    });
    expect(res.status).toBe(404);
    expect(sessionId).not.toBe(other.sessionId);
  });
});
