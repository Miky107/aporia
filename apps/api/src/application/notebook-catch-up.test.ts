import { describe, expect, it } from "vitest";
import type { LearnerEvent, LearnerEventLog } from "../ports/learner-events.js";
import { createMemoryNotebookStore } from "../infrastructure/memory/notebook-store.js";
import { createMemoryTables } from "../infrastructure/memory/tables.js";
import { CATCH_UP_BATCH, catchUpProjection } from "./notebook-catch-up.js";

const OWNER = "learner-1";
const NOW = new Date("2026-10-20T15:00:00Z");

/** A log over a mutable array, so a test can append events between calls. */
function logOver(events: LearnerEvent[]): LearnerEventLog {
  return {
    listAfter: (_ownerId, afterId, limit) => {
      const start = afterId === null ? 0 : events.findIndex((event) => event.id === afterId) + 1;
      return Promise.resolve(events.slice(start, start + limit));
    },
  };
}

function utterance(id: string, text: string): LearnerEvent {
  return {
    id,
    sessionId: "session-1",
    threadId: "thread-1",
    createdAt: NOW,
    type: "user.utterance",
    payload: { text },
  };
}

function pin(id: string, momentId: string, pinnedName: string): LearnerEvent {
  return {
    id,
    sessionId: "session-1",
    threadId: "thread-1",
    createdAt: NOW,
    type: "moment.pin",
    payload: { momentId, pinnedName },
  };
}

function question(id: string, utteranceId: string): LearnerEvent {
  return {
    id,
    sessionId: "session-1",
    threadId: "thread-1",
    createdAt: NOW,
    type: "interpretation.made",
    payload: { intent: "question", utteranceId },
  };
}

function setup() {
  const tables = createMemoryTables();
  return { store: createMemoryNotebookStore(tables) };
}

describe("notebook catch-up", () => {
  it("folds new events into the projection and advances the cursor past the last one", async () => {
    const { store } = setup();
    const events = [
      utterance("e1", "limits are about direction"),
      pin("e2", "moment-1", "Limit graph"),
    ];
    const state = await catchUpProjection(store, logOver(events), OWNER);
    expect(state.cursor).toBe("e2");
    expect(state.entries.map((entry) => [entry.kind, entry.sourceEventId, entry.text])).toEqual([
      ["pin", "e2", "Limit graph"],
    ]);
    expect((await store.loadProjection(OWNER)).cursor).toBe("e2");
  });

  it("returns the stored state unchanged when no event is new", async () => {
    const { store } = setup();
    const log = logOver([utterance("e1", "limits"), pin("e2", "moment-1", "Graph")]);
    const first = await catchUpProjection(store, log, OWNER);
    const second = await catchUpProjection(store, log, OWNER);
    expect(second).toEqual(first);
  });

  it("reads at most CATCH_UP_BATCH events per call and resumes after them on the next call", async () => {
    const { store } = setup();
    const events = Array.from({ length: CATCH_UP_BATCH + 1 }, (_, index) =>
      utterance(`e${String(index).padStart(4, "0")}`, `turn ${String(index)}`),
    );
    const log = logOver(events);
    const first = await catchUpProjection(store, log, OWNER);
    expect(first.cursor).toBe(events[CATCH_UP_BATCH - 1]?.id);
    const second = await catchUpProjection(store, log, OWNER);
    expect(second.cursor).toBe(events[CATCH_UP_BATCH]?.id);
  });

  it("quotes an utterance that was read in an earlier batch", async () => {
    const { store } = setup();
    const events: LearnerEvent[] = [utterance("e1", "what is a limit")];
    await catchUpProjection(store, logOver(events), OWNER);
    events.push(question("e2", "e1"));
    const state = await catchUpProjection(store, logOver(events), OWNER);
    expect(state.entries.map((entry) => [entry.kind, entry.text])).toEqual([
      ["question", "what is a limit"],
    ]);
  });

  it("keeps the projection scoped to the owner", async () => {
    const { store } = setup();
    const log = logOver([utterance("e1", "limits"), pin("e2", "moment-1", "Graph")]);
    await catchUpProjection(store, log, OWNER);
    expect((await store.loadProjection("someone-else")).entries).toEqual([]);
  });
});
