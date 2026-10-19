import { describe, expect, it } from "vitest";
import type { SessionEventDraft } from "../../domain/events/event.js";
import { createMemoryEventLog } from "./event-log.js";

function draft(sessionId: string): SessionEventDraft {
  return { sessionId, turnId: "t1", type: "user.utterance", ts: new Date(0), body: {} };
}

describe("createMemoryEventLog", () => {
  it("assigns sequence numbers from 1 within each session", async () => {
    const log = createMemoryEventLog();
    const first = await log.append(draft("s1"));
    const second = await log.append(draft("s1"));
    const other = await log.append(draft("s2"));
    expect([first.seq, second.seq, other.seq]).toEqual([1, 2, 1]);
  });

  it("lists only the events of the requested session", async () => {
    const log = createMemoryEventLog();
    await log.append(draft("s1"));
    await log.append(draft("s2"));
    expect((await log.list("s1")).map((e) => e.sessionId)).toEqual(["s1"]);
  });

  it("returns a snapshot that later appends do not change", async () => {
    const log = createMemoryEventLog();
    await log.append(draft("s1"));
    const snapshot = await log.list("s1");
    await log.append(draft("s1"));
    expect(snapshot).toHaveLength(1);
    expect(await log.list("s1")).toHaveLength(2);
  });
});
