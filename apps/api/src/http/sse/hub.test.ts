import { describe, expect, it } from "vitest";
import type { SessionEvent } from "../../domain/events/event.js";
import { createMemoryEventBus } from "../../adapters/memory/event-bus.js";
import { createStreamHub } from "./hub.js";

function event(seq: number, type = "tutor.delta", sessionId = "s1"): SessionEvent {
  return { sessionId, turnId: "t1", type, ts: new Date(0), body: {}, seq };
}

function setup(capacity = 8) {
  const bus = createMemoryEventBus();
  const hub = createStreamHub({ bus, capacity });
  return { bus, hub };
}

describe("createStreamHub", () => {
  it("delivers live streamed events to attached listeners", () => {
    const { bus, hub } = setup();
    const seen: number[] = [];
    hub.attach("s1", 0, (e) => seen.push(e.seq));
    bus.publish(event(1));
    expect(seen).toEqual([1]);
  });

  it("replays only buffered events newer than lastEventId", () => {
    const { bus, hub } = setup();
    [1, 2, 3].forEach((seq) => { bus.publish(event(seq)); });
    const seen: number[] = [];
    hub.attach("s1", 1, (e) => seen.push(e.seq));
    expect(seen).toEqual([2, 3]);
  });

  it("keeps only the newest events when the buffer is full", () => {
    const { bus, hub } = setup(2);
    [1, 2, 3].forEach((seq) => { bus.publish(event(seq)); });
    const seen: number[] = [];
    hub.attach("s1", 0, (e) => seen.push(e.seq));
    expect(seen).toEqual([2, 3]);
  });

  it("does not buffer or deliver event types that are not streamed", () => {
    const { bus, hub } = setup();
    bus.publish(event(1, "user.utterance"));
    const seen: number[] = [];
    hub.attach("s1", 0, (e) => seen.push(e.seq));
    expect(seen).toEqual([]);
  });

  it("isolates sessions from each other", () => {
    const { bus, hub } = setup();
    bus.publish(event(1, "tutor.delta", "other"));
    const seen: number[] = [];
    hub.attach("s1", 0, (e) => seen.push(e.seq));
    expect(seen).toEqual([]);
  });

  it("stops delivering after the returned unsubscribe runs", () => {
    const { bus, hub } = setup();
    const seen: number[] = [];
    const detach = hub.attach("s1", 0, (e) => seen.push(e.seq));
    detach();
    bus.publish(event(1));
    expect(seen).toEqual([]);
  });
});
