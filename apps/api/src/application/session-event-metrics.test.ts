import type { SessionEventDraft } from "@aporia/tutor";
import { describe, expect, it } from "vitest";
import { systemClock } from "../adapters/system/clock.js";
import { createMemoryMetrics } from "../adapters/metrics/memory.js";
import { declareAporiaMetrics, DECLARED_COUNTERS } from "../adapters/metrics/registry.js";
import { createMemoryEventStore } from "../infrastructure/memory/event-store.js";
import type { SessionEventStore } from "../ports/session-events.js";
import {
  EVENT_CATALOG,
  eventTypeLabel,
  OTHER_EVENT_TYPE,
  withSessionEventMetrics,
} from "./session-event-metrics.js";

const COUNTER = DECLARED_COUNTERS.sessionEvents.name;

/** A draft with no payload: the memory store does not validate payloads. */
function draft(event: string): SessionEventDraft {
  return { event, data: {} } as unknown as SessionEventDraft;
}

function setup(store: SessionEventStore = createMemoryEventStore({ clock: systemClock })) {
  const memory = createMemoryMetrics();
  const decorated = withSessionEventMetrics(store, declareAporiaMetrics(memory));
  return { memory, decorated };
}

describe("withSessionEventMetrics", () => {
  it("counts a streamed event under its own type and returns it stamped", async () => {
    const { memory, decorated } = setup();
    const event = await decorated.append("s-1", draft("turn.completed"));
    expect(event).toMatchObject({ event: "turn.completed", data: { seq: 0 } });
    expect(memory.counterValue(COUNTER, { type: "turn.completed" })).toBe(1);
  });

  it("counts an internal event recorded through record under its own type", async () => {
    const { memory, decorated } = setup();
    await decorated.record({ sessionId: "s-1", type: "user.utterance", payload: {} });
    expect(memory.counterValue(COUNTER, { type: "user.utterance" })).toBe(1);
  });

  it("labels a type outside the catalog as other", async () => {
    const { memory, decorated } = setup();
    await decorated.append("s-1", draft("made.up"));
    expect(memory.counterValue(COUNTER, { type: OTHER_EVENT_TYPE })).toBe(1);
    expect(memory.counterValue(COUNTER, { type: "made.up" })).toBe(0);
  });

  it("does not count a write that failed", async () => {
    const failing: SessionEventStore = {
      ...createMemoryEventStore({ clock: systemClock }),
      append: () => Promise.reject(new Error("db down")),
      record: () => Promise.reject(new Error("db down")),
    };
    const { memory, decorated } = setup(failing);
    await expect(decorated.append("s-1", draft("turn.completed"))).rejects.toThrow("db down");
    await expect(
      decorated.record({ sessionId: "s-1", type: "moment.pin", payload: {} }),
    ).rejects.toThrow("db down");
    expect(memory.counterValue(COUNTER, { type: "turn.completed" })).toBe(0);
    expect(memory.counterValue(COUNTER, { type: "moment.pin" })).toBe(0);
  });

  it("passes reads through to the wrapped store", async () => {
    const { decorated } = setup();
    await decorated.append("s-1", draft("turn.completed"));
    const page = await decorated.after("s-1", -1, 10);
    expect(page.map((event) => event.event)).toEqual(["turn.completed"]);
  });
});

describe("eventTypeLabel", () => {
  it("keeps catalog types and the internal types, and maps the rest to other", () => {
    expect(EVENT_CATALOG.has("turn.completed")).toBe(true);
    expect(eventTypeLabel("assessment.recorded")).toBe("assessment.recorded");
    expect(eventTypeLabel("moment.focus")).toBe("moment.focus");
    expect(eventTypeLabel("not.a.type")).toBe(OTHER_EVENT_TYPE);
  });
});
