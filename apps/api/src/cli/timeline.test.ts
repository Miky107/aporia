import { describe, expect, it } from "vitest";
import {
  countTurns,
  formatEventLine,
  formatTimeline,
  seqOf,
  takeThroughTurn,
  TURN_BOUNDARY_EVENT,
  type TimelineEvent,
} from "./timeline.js";

function event(name: string, data: Record<string, unknown> = {}): TimelineEvent {
  return { event: name, data };
}

const SESSION: readonly TimelineEvent[] = [
  event("moment.created", { seq: 0 }),
  event("turn.completed", { seq: 1 }),
  event("tutor.delta", { seq: 2 }),
  event("turn.completed", { seq: 3 }),
  event("tutor.delta", { seq: 4 }),
];

describe("timeline", () => {
  it("names the turn boundary event the replay counts", () => {
    expect(TURN_BOUNDARY_EVENT).toBe("turn.completed");
  });

  it("reads a sequence number only when it is a safe integer", () => {
    expect(seqOf(event("x", { seq: 3 }))).toBe(3);
    expect(seqOf(event("x", { seq: "3" }))).toBeUndefined();
    expect(seqOf(event("x", { seq: 1.5 }))).toBeUndefined();
    expect(seqOf(event("x"))).toBeUndefined();
  });

  it("prints seq, timestamp, type and payload field names, never the values", () => {
    const line = formatEventLine(
      event("moment.created", {
        schemaVersion: "1",
        seq: 4,
        ts: "2026-10-20T10:00:00.000Z",
        momentId: "m-1",
        text: "secret answer",
      }),
    );
    expect(line).toBe("    4  2026-10-20T10:00:00.000Z  moment.created  [momentId, text]");
    expect(line).not.toContain("secret answer");
  });

  it("shows dashes for a missing sequence number and timestamp", () => {
    expect(formatEventLine(event("turn.completed"))).toBe("    -  -  turn.completed  []");
  });

  it("formats one line per event", () => {
    expect(formatTimeline(SESSION)).toHaveLength(SESSION.length);
  });

  it("counts turn boundaries", () => {
    expect(countTurns(SESSION)).toBe(2);
    expect(countTurns([])).toBe(0);
  });

  it("keeps the events up to and including the requested turn boundary", () => {
    expect(takeThroughTurn(SESSION, 1)?.map((item) => item.data.seq)).toEqual([0, 1]);
    expect(takeThroughTurn(SESSION, 2)?.map((item) => item.data.seq)).toEqual([0, 1, 2, 3]);
  });

  it("returns undefined when the session has fewer turns than requested", () => {
    expect(takeThroughTurn(SESSION, 3)).toBeUndefined();
    expect(takeThroughTurn([], 1)).toBeUndefined();
  });
});
