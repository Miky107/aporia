import { describe, expect, it } from "vitest";
import { createTestApp } from "../../test-support/fixtures.js";
import { sendJson } from "../../test-support/http.js";
import { openStream, type OpenStream, type SseFrame } from "../../test-support/sse.js";
import { createThreadAndSession, postTurn, utteranceBody } from "../../test-support/scenario.js";
import { parseLastEventId } from "./stream-route.js";

const SESSION_404 = "00000000-0000-4000-8000-0000000000ff";

function isPatch(frame: SseFrame): boolean {
  return frame.event === "moment.patch";
}

function eventsOf(frames: readonly SseFrame[]): (string | undefined)[] {
  return frames.map((frame) => frame.event);
}

async function streamFor(sessionId: string, app: ReturnType<typeof createTestApp>["app"], headers?: Record<string, string>): Promise<OpenStream> {
  return openStream(app, { path: `/v1/sessions/${sessionId}/stream`, ...(headers === undefined ? {} : { headers }) });
}

describe("parseLastEventId", () => {
  it.each([
    [undefined, 0],
    ["12", 12],
    [" 7 ", 7],
    ["abc", 0],
    ["-1", 0],
  ])("parses %j as %i", (raw, expected) => {
    expect(parseLastEventId(raw)).toBe(expected);
  });
});

describe("GET /v1/sessions/:sessionId/stream access", () => {
  it("answers 401 without a bearer token", async () => {
    const { app } = createTestApp();
    const res = await app.request(`/v1/sessions/${SESSION_404}/stream`);
    expect(res.status).toBe(401);
  });

  it("answers 404 problem+json for a session that does not exist", async () => {
    const { app } = createTestApp();
    const res = await sendJson(app, { method: "GET", path: `/v1/sessions/${SESSION_404}/stream` });
    expect(res.status).toBe(404);
    expect(res.contentType).toContain("application/problem+json");
  });
});

describe("GET /v1/sessions/:sessionId/stream frames", () => {
  it("streams the turn in fixed order with a monotonic seq and the envelope", async () => {
    const { app } = createTestApp();
    const { sessionId } = await createThreadAndSession(app);
    const stream = await streamFor(sessionId, app);
    expect(stream.status).toBe(200);

    await postTurn(app, sessionId, utteranceBody(0));
    const frames = await stream.waitFor((all) => all.some(isPatch));
    stream.close();

    expect(eventsOf(frames)).toEqual(["tutor.delta", "tutor.delta", "tutor.delta", "moment.created", "moment.patch"]);
    expect(frames.map((frame) => frame.id)).toEqual([2, 3, 4, 5, 6]);
    expect(new Set(frames.map((frame) => frame.data?.turnId)).size).toBe(1);
    for (const frame of frames) {
      expect(frame.data).toMatchObject({ schemaVersion: "1", seq: frame.id });
      expect(typeof frame.data?.ts).toBe("string");
    }
  });

  it("streams the placeholder tutor text in order and names Fig. 1", async () => {
    const { app } = createTestApp();
    const { sessionId } = await createThreadAndSession(app);
    const stream = await streamFor(sessionId, app);
    await postTurn(app, sessionId, utteranceBody(0));
    const frames = await stream.waitFor((all) => all.some(isPatch));
    stream.close();
    const text = frames
      .filter((frame) => frame.event === "tutor.delta")
      .map((frame) => String(frame.data?.text))
      .join("");
    expect(text).toContain("Mira la Fig. 1");
  });

  it("keeps seq strictly increasing across two turns, skipping the non-streamed user.utterance", async () => {
    const { app } = createTestApp();
    const { sessionId } = await createThreadAndSession(app);
    const stream = await streamFor(sessionId, app);
    await postTurn(app, sessionId, utteranceBody(0));
    await postTurn(app, sessionId, utteranceBody(1));
    const frames = await stream.waitFor((all) => all.filter(isPatch).length === 2);
    stream.close();
    expect(frames.map((frame) => frame.id)).toEqual([2, 3, 4, 5, 6, 8, 9, 10, 11, 12]);
  });
});

describe("GET /v1/sessions/:sessionId/stream resume and heartbeat", () => {
  it("replays events after Last-Event-ID on reconnect", async () => {
    const { app } = createTestApp();
    const { sessionId } = await createThreadAndSession(app);
    await postTurn(app, sessionId, utteranceBody(0));
    const stream = await streamFor(sessionId, app, { "last-event-id": "4" });
    const frames = await stream.waitFor((all) => all.length >= 2);
    stream.close();
    expect(frames.map((frame) => frame.id)).toEqual([5, 6]);
  });

  it("replays the whole buffer when Last-Event-ID is absent", async () => {
    const { app } = createTestApp();
    const { sessionId } = await createThreadAndSession(app);
    await postTurn(app, sessionId, utteranceBody(0));
    const stream = await streamFor(sessionId, app);
    const frames = await stream.waitFor((all) => all.length >= 5);
    stream.close();
    expect(frames.map((frame) => frame.id)).toEqual([2, 3, 4, 5, 6]);
  });

  it("sends heartbeat comment frames on an idle stream", async () => {
    const { app } = createTestApp({ heartbeatMs: 10 });
    const { sessionId } = await createThreadAndSession(app);
    const stream = await streamFor(sessionId, app);
    const frames = await stream.waitFor((all) => all.some((frame) => frame.comment === "heartbeat"));
    stream.close();
    expect(frames.some((frame) => frame.comment === "heartbeat")).toBe(true);
  });
});
