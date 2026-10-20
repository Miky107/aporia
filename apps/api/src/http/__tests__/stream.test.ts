import { afterEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { createThreadAndSession, postTurn, utteranceBody } from "../../test-support/scenario.js";
import { openStream, type OpenStream, type SseFrame } from "../../test-support/sse.js";
import { sendJson } from "../../test-support/http.js";

let current: TestApp | undefined;
const opened: OpenStream[] = [];
const boot = (): TestApp => (current = createTestApp());
const open = async (...args: Parameters<typeof openStream>): Promise<OpenStream> => {
  const stream = await openStream(...args);
  opened.push(stream);
  return stream;
};
afterEach(async () => {
  for (const stream of opened.splice(0)) stream.close();
  await current?.root.shutdown();
  current = undefined;
});

const hasType = (type: string) => (frames: readonly SseFrame[]) => frames.some((f) => f.event === type);
const ids = (frames: readonly SseFrame[]): number[] => frames.flatMap((f) => (f.id === undefined ? [] : [f.id]));

describe("GET /v1/sessions/{id}/stream", () => {
  it("forwards the tutor's events with contiguous 0-based seq as a turn runs", async () => {
    const { app } = boot();
    const { sessionId } = await createThreadAndSession(app);
    const stream = await open(app, { path: `/v1/sessions/${sessionId}/stream` });
    expect(stream.status).toBe(200);
    await postTurn(app, sessionId, utteranceBody(1));
    const frames = await stream.waitFor((f) => f.some((x) => x.event === "turn.completed" || x.event === "scene.degraded" || x.event === "turn.failed"), 5000);
    const sequence = ids(frames);
    expect(sequence.length).toBeGreaterThan(1);
    expect(sequence).toEqual(sequence.map((_, i) => (sequence[0] ?? 0) + i));
  });

  it("resumes after Last-Event-ID without repeating or skipping events", async () => {
    const { app } = boot();
    const { sessionId } = await createThreadAndSession(app);
    const first = await open(app, { path: `/v1/sessions/${sessionId}/stream` });
    await postTurn(app, sessionId, utteranceBody(1));
    const all = ids(await first.waitFor((f) => ids(f).length >= 3, 5000));
    first.close();
    const resumed = await open(app, { path: `/v1/sessions/${sessionId}/stream`, headers: { "last-event-id": String(all[0]) } });
    const replay = ids(await resumed.waitFor((f) => ids(f).length >= all.length - 1, 5000));
    expect(replay.slice(0, all.length - 1)).toEqual(all.slice(1));
  });

  it("writes an open comment frame immediately so headers flush before the first event", async () => {
    const { app } = boot();
    const { sessionId } = await createThreadAndSession(app);
    const stream = await open(app, { path: `/v1/sessions/${sessionId}/stream` });
    const frames = await stream.waitFor((f) => f.length > 0, 500);
    expect(frames[0]).toEqual({ comment: "open" });
  });

  it("emits a system.tick heartbeat without an id while idle", async () => {
    const { app } = boot();
    const { sessionId } = await createThreadAndSession(app);
    const stream = await open(app, { path: `/v1/sessions/${sessionId}/stream` });
    const frames = await stream.waitFor(hasType("system.tick"), 2000);
    expect(frames.find((f) => f.event === "system.tick")?.id).toBeUndefined();
  });

  it("answers 404 for another learner's session and 429 past the stream cap", async () => {
    const { app } = boot();
    const { sessionId } = await createThreadAndSession(app);
    expect((await sendJson(app, { method: "GET", path: `/v1/sessions/${sessionId}/stream`, as: "learner-2" })).status).toBe(404);
    await open(app, { path: `/v1/sessions/${sessionId}/stream` });
    await open(app, { path: `/v1/sessions/${sessionId}/stream` });
    const third = await sendJson(app, { method: "GET", path: `/v1/sessions/${sessionId}/stream` });
    expect(third.status).toBe(429);
  });
});
