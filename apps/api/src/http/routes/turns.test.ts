import { describe, expect, it } from "vitest";
import { createTestApp } from "../../test-support/fixtures.js";
import { sendJson } from "../../test-support/http.js";
import { createThreadAndSession, postTurn, utteranceBody } from "../../test-support/scenario.js";

const TURNS_PATH = (sessionId: string): string => `/v1/sessions/${sessionId}/turns`;

describe("POST /v1/sessions/:sessionId/turns", () => {
  it("accepts a valid turn with 202 and no body", async () => {
    const { app } = createTestApp();
    const { sessionId } = await createThreadAndSession(app);
    const res = await postTurn(app, sessionId, utteranceBody(0));
    expect(res.status).toBe(202);
    expect(res.body).toBeUndefined();
  });

  it("records user.utterance before the tutor events", async () => {
    const { app, ports } = createTestApp();
    const { sessionId } = await createThreadAndSession(app);
    await postTurn(app, sessionId, utteranceBody(0));
    const types = (await ports.events.list(sessionId)).map((event) => event.type);
    expect(types).toEqual([
      "user.utterance",
      "tutor.delta",
      "tutor.delta",
      "tutor.delta",
      "moment.created",
      "moment.patch",
    ]);
  });

  it("rejects a malformed JSON body with malformed-json", async () => {
    const { app } = createTestApp();
    const { sessionId } = await createThreadAndSession(app);
    const res = await sendJson(app, { method: "POST", path: TURNS_PATH(sessionId), rawBody: "{" });
    expect(res.status).toBe(400);
    expect((res.body as { type: string }).type).toMatch(/\/malformed-json$/u);
  });

  it("rejects a missing body", async () => {
    const { app } = createTestApp();
    const { sessionId } = await createThreadAndSession(app);
    const res = await sendJson(app, { method: "POST", path: TURNS_PATH(sessionId) });
    expect(res.status).toBe(400);
  });

  it("returns 404 for a session that does not exist", async () => {
    const { app } = createTestApp();
    const res = await postTurn(app, "00000000-0000-4000-8000-0000000000ff", utteranceBody(0));
    expect(res.status).toBe(404);
  });

  it("rejects a non-uuid session id", async () => {
    const { app } = createTestApp();
    const res = await postTurn(app, "not-a-uuid", utteranceBody(0));
    expect(res.status).toBe(400);
  });
});

describe("POST /v1/sessions/:sessionId/turns idempotency", () => {
  it.each([
    ["an identical body", {}, 202],
    ["a body with a different text", { text: "Otra pregunta" }, 409],
    ["a body with a different modality", { modality: "gesture" }, 409],
    ["a body with a different language", { lang: "en" }, 409],
    ["a body with a different fromMomentId", { fromMomentId: "00000000-0000-4000-8000-0000000000aa" }, 409],
  ])("answers %s of a repeated clientSeq with %i", async (_label, change, status) => {
    const { app, ports } = createTestApp();
    const { sessionId } = await createThreadAndSession(app);
    await postTurn(app, sessionId, utteranceBody(5));
    const res = await postTurn(app, sessionId, utteranceBody(5, change));
    expect(res.status).toBe(status);
    const utterances = (await ports.events.list(sessionId)).filter((e) => e.type === "user.utterance");
    expect(utterances).toHaveLength(1);
  });

  it("answers 409 as a problem document for a conflicting duplicate", async () => {
    const { app } = createTestApp();
    const { sessionId } = await createThreadAndSession(app);
    await postTurn(app, sessionId, utteranceBody(1));
    const res = await postTurn(app, sessionId, utteranceBody(1, { text: "distinto" }));
    expect(res.contentType).toContain("application/problem+json");
    expect((res.body as { type: string }).type).toMatch(/\/conflict$/u);
  });

  it("treats the same body with keys in another order as identical", async () => {
    const { app } = createTestApp();
    const { sessionId } = await createThreadAndSession(app);
    await postTurn(app, sessionId, utteranceBody(2));
    const reordered = '{"lang":"es","text":"¿Qué es f(x)?","modality":"text","clientSeq":2}';
    const res = await sendJson(app, { method: "POST", path: TURNS_PATH(sessionId), rawBody: reordered });
    expect(res.status).toBe(202);
  });

  it("scopes clientSeq to the session", async () => {
    const { app } = createTestApp();
    const first = await createThreadAndSession(app);
    const second = await createThreadAndSession(app);
    await postTurn(app, first.sessionId, utteranceBody(0));
    const res = await postTurn(app, second.sessionId, utteranceBody(0, { text: "otra sesión" }));
    expect(res.status).toBe(202);
  });
});

describe("POST /v1/sessions/:sessionId/turns body validation", () => {
  it.each([
    ["clientSeq is missing", { clientSeq: undefined }],
    ["clientSeq is negative", { clientSeq: -1 }],
    ["modality is unknown", { modality: "smoke" }],
    ["an unknown member is present", { extra: true }],
    ["text exceeds 4000 characters", { text: "x".repeat(4001) }],
  ])("rejects a body where %s", async (_label, change) => {
    const { app } = createTestApp();
    const { sessionId } = await createThreadAndSession(app);
    const res = await postTurn(app, sessionId, { ...utteranceBody(0), ...change });
    expect(res.status).toBe(400);
    expect((res.body as { errors: { source: string }[] }).errors[0]?.source).toBe("body");
  });
});
