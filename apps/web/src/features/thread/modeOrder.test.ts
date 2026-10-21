import { describe, expect, it } from "vitest";

import { eventFor } from "../../test/events";
import { NOW } from "../../test/fixtures";
import type { SessionEvent } from "../session/contracts";
import { parseSessionMessage } from "../session/stream/parseMessage";
import { createThreadStore } from "./threadStore";

function modeEvent(mode: "learn" | "debug" | "practice", seq: number): SessionEvent {
  return eventFor("thread.mode_changed", { mode, source: "person" }, seq);
}

describe("thread mode ordering", () => {
  it("keeps the live mode when a read issued before it resolves late", () => {
    const store = createThreadStore();
    const stamp = store.getState().modeVersion;
    store.getState().applyEvent(modeEvent("debug", 1));
    store.getState().applyRead({ mode: "learn", source: "inferred" }, stamp);
    expect(store.getState().stance).toEqual({ mode: "debug", source: "person" });
  });

  it("takes a read issued after the live mode event", () => {
    const store = createThreadStore();
    store.getState().applyEvent(modeEvent("debug", 1));
    const stamp = store.getState().modeVersion;
    store.getState().applyRead({ mode: "practice", source: "person" }, stamp);
    expect(store.getState().stance).toEqual({ mode: "practice", source: "person" });
  });

  it("ignores a duplicate or older mode event", () => {
    const store = createThreadStore();
    store.getState().applyEvent(modeEvent("debug", 5));
    const version = store.getState().modeVersion;
    store.getState().applyEvent(modeEvent("learn", 5));
    store.getState().applyEvent(modeEvent("practice", 3));
    expect(store.getState().stance).toEqual({ mode: "debug", source: "person" });
    expect(store.getState().modeVersion).toBe(version);
  });

  it("applies a mode event that carries no turnId", () => {
    const store = createThreadStore();
    const raw = JSON.stringify({
      schemaVersion: "1",
      seq: 2,
      ts: NOW,
      mode: "debug",
      source: "person",
    });
    const event = parseSessionMessage("thread.mode_changed", raw);
    expect(event).toBeDefined();
    if (event !== undefined) store.getState().applyEvent(event);
    expect(store.getState().stance).toEqual({ mode: "debug", source: "person" });
    expect(store.getState().lastSeq).toBe(2);
  });

  it("drops a read issued before a thread switch", () => {
    const store = createThreadStore();
    const stamp = store.getState().modeVersion;
    store.getState().restore({ title: "", items: [], figures: {}, figureOrder: [], lastSeq: null });
    store.getState().applyRead({ mode: "debug", source: "person" }, stamp);
    expect(store.getState().stance).toBeNull();
  });
});
