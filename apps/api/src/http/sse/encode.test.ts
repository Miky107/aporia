import { describe, expect, it } from "vitest";
import type { SessionEvent } from "../../domain/events/event.js";
import { encodeSseFrame, HEARTBEAT_FRAME } from "./encode.js";

function frameData(frame: string): Record<string, unknown> {
  const dataLine = frame.split("\n").find((line) => line.startsWith("data: "));
  return JSON.parse(dataLine?.slice(6) ?? "null") as Record<string, unknown>;
}

const EVENT: SessionEvent = {
  sessionId: "s1",
  turnId: "t1",
  type: "tutor.delta",
  ts: new Date("2026-10-19T10:00:00.000Z"),
  body: { text: "hola", seq: 99 },
  seq: 3,
};

describe("encodeSseFrame", () => {
  it("writes id, event and data lines terminated by a blank line", () => {
    const frame = encodeSseFrame(EVENT);
    expect(frame.startsWith("id: 3\nevent: tutor.delta\ndata: {")).toBe(true);
    expect(frame.endsWith("}\n\n")).toBe(true);
  });

  it("builds the envelope and lets it override body members with the same name", () => {
    expect(frameData(encodeSseFrame(EVENT))).toEqual({
      text: "hola",
      seq: 3,
      schemaVersion: "1",
      turnId: "t1",
      ts: "2026-10-19T10:00:00.000Z",
    });
  });

  it("exposes a comment frame for heartbeats", () => {
    expect(HEARTBEAT_FRAME).toBe(": heartbeat\n\n");
  });
});
