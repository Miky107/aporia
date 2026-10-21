import { beforeEach, describe, expect, it } from "vitest";

import { createdEvent, eventFor, SAMPLES } from "../../test/events";
import { MOMENT_ID, TURN_ID } from "../../test/fixtures";
import { EMPTY_THREAD } from "../thread/threadData";
import { threadStore } from "../thread/threadStore";
import type { SessionEventName } from "./contracts";
import { applySessionEvent } from "./applySessionEvent";

beforeEach(() => {
  threadStore.getState().restore(EMPTY_THREAD);
  applySessionEvent(createdEvent(1));
});

describe("applySessionEvent", () => {
  it.each(Object.keys(SAMPLES) as SessionEventName[])(
    "leaves the thread in a sensible state after %s",
    (name) => {
      applySessionEvent(eventFor(name, SAMPLES[name], 2));
      const state = threadStore.getState();
      expect(state.lastSeq).toBe(2);
      expect(state.figureOrder).toEqual([MOMENT_ID]);
      expect(Object.keys(state.figures)).toEqual([MOMENT_ID]);
    },
  );

  it("appends streamed text to the tutor turn", () => {
    applySessionEvent(eventFor("tutor.delta", { text: "Hola." }, 2));
    applySessionEvent(eventFor("tutor.delta", { text: "¿Qué ves?" }, 3));
    const turn = threadStore
      .getState()
      .items.find((item) => item.kind === "tutor" && item.turnId === TURN_ID);
    expect(turn).toMatchObject({ text: "Hola. ¿Qué ves?" });
  });

  it("does not duplicate a figure that arrives twice", () => {
    applySessionEvent(createdEvent(2));
    expect(threadStore.getState().figureOrder).toEqual([MOMENT_ID]);
  });

  it("ignores a replayed event", () => {
    applySessionEvent(eventFor("tutor.delta", { text: "Uno." }, 2));
    const before = threadStore.getState().items;
    applySessionEvent(eventFor("tutor.delta", { text: "Dos." }, 2));
    expect(threadStore.getState().items).toBe(before);
  });
});
