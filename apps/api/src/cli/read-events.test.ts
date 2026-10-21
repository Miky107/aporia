import type { SessionEvent } from "@aporia/core/generated";
import type { SessionEventDraft } from "@aporia/tutor";
import { describe, expect, it } from "vitest";
import { systemClock } from "../adapters/system/clock.js";
import { createMemoryEventStore } from "../infrastructure/memory/event-store.js";
import type { SessionEventStore } from "../ports/session-events.js";
import { READ_PAGE_SIZE, readAllEvents } from "./read-events.js";

function draft(): SessionEventDraft {
  return { event: "tutor.delta", data: {} } as unknown as SessionEventDraft;
}

/** A stored event with the given sequence number, for stores that replay fixed pages. */
function stored(seq: number | undefined): SessionEvent {
  const data = seq === undefined ? {} : { seq };
  return { event: "tutor.delta", data } as unknown as SessionEvent;
}

async function memoryWith(count: number): Promise<SessionEventStore> {
  const store = createMemoryEventStore({ clock: systemClock });
  for (let index = 0; index < count; index += 1) await store.append("s-1", draft());
  return store;
}

describe("readAllEvents", () => {
  it("reads every event in ascending order across pages", async () => {
    const store = await memoryWith(5);
    const events = await readAllEvents(store, "s-1", 2);
    expect(events.map((event) => event.data.seq)).toEqual([0, 1, 2, 3, 4]);
  });

  it("stops at the first short page without asking again", async () => {
    const after = { calls: 0 };
    const store: Pick<SessionEventStore, "after"> = {
      after: (_sessionId, _afterSeq, limit) => {
        after.calls += 1;
        return Promise.resolve([stored(0), stored(1)].slice(0, limit));
      },
    };
    const events = await readAllEvents(store, "s-1", 5);
    expect(events).toHaveLength(2);
    expect(after.calls).toBe(1);
  });

  it("returns an empty list for a session with no events", async () => {
    expect(await readAllEvents(await memoryWith(0), "s-1")).toEqual([]);
  });

  it("uses the default page size when none is given", () => {
    expect(READ_PAGE_SIZE).toBe(500);
  });

  it("fails rather than loop when a full page does not advance the cursor", async () => {
    const store: Pick<SessionEventStore, "after"> = {
      after: () => Promise.resolve([stored(0)]),
    };
    await expect(readAllEvents(store, "s-1", 1)).rejects.toThrow(/does not advance past seq 0/u);
  });

  it("fails when a full page carries an event without a sequence number", async () => {
    const store: Pick<SessionEventStore, "after"> = {
      after: () => Promise.resolve([stored(undefined)]),
    };
    await expect(readAllEvents(store, "s-1", 1)).rejects.toThrow(/does not advance past seq -1/u);
  });
});
