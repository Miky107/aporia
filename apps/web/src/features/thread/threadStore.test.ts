import { describe, expect, it } from "vitest";

import { createdEvent, eventFor } from "../../test/events";
import { MOMENT_ID } from "../../test/fixtures";
import { createThreadStore, threadDataOf } from "./threadStore";
import { EMPTY_THREAD } from "./threadData";

describe("threadStore", () => {
  it("applies session events through the reducer", () => {
    const store = createThreadStore();
    store.getState().applyEvent(eventFor("tutor.delta", { text: "Hola." }, 1));
    expect(store.getState().items).toMatchObject([
      { kind: "tutor", text: "Hola.", turnId: "turn-1" },
    ]);
    expect(store.getState().lastSeq).toBe(1);
  });

  it("takes the thread title from the first learner message only", () => {
    const store = createThreadStore();
    store
      .getState()
      .addLearnerMessage({ text: "  Fracciones  ", fromMomentId: null, role: "message" });
    store.getState().addLearnerMessage({ text: "Otra cosa", fromMomentId: null, role: "message" });
    expect(store.getState().title).toBe("Fracciones");
    expect(store.getState().items.map((item) => item.id)).toEqual(["learner-1", "learner-2"]);
  });

  it("sets a numeric parameter on its figure and ignores unknown figures", () => {
    const store = createThreadStore();
    store.getState().applyEvent(createdEvent(1));
    store.getState().setParam(MOMENT_ID, "n", 4);
    store.getState().setParam("missing", "n", 9);
    expect(store.getState().figures[MOMENT_ID]?.params).toEqual({ n: 4 });
    expect(store.getState().figures.missing).toBeUndefined();
  });

  it("pins a figure", () => {
    const store = createThreadStore();
    store.getState().applyEvent(createdEvent(1));
    store.getState().markPinned(MOMENT_ID);
    expect(store.getState().figures[MOMENT_ID]?.pinned).toBe(true);
  });

  it("sets the figure the next message is about", () => {
    const store = createThreadStore();
    store.getState().setAskFrom(MOMENT_ID);
    expect(store.getState().askFromId).toBe(MOMENT_ID);
    store.getState().setAskFrom(null);
    expect(store.getState().askFromId).toBeNull();
  });

  it("restores a persisted snapshot and clears the ask banner", () => {
    const store = createThreadStore();
    store.getState().setAskFrom(MOMENT_ID);
    store.getState().restore({ ...EMPTY_THREAD, title: "Guardada", lastSeq: 12 });
    expect(store.getState()).toMatchObject({ title: "Guardada", lastSeq: 12, askFromId: null });
  });

  it("exposes only the persisted fields of the thread", () => {
    const store = createThreadStore();
    store.getState().setAskFrom(MOMENT_ID);
    expect(Object.keys(threadDataOf(store.getState())).sort()).toEqual([
      "figureOrder",
      "figures",
      "items",
      "lastSeq",
      "title",
    ]);
  });
});
