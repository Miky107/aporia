import { beforeEach, describe, expect, it } from "vitest";

import { chatStore } from "../chat/chatStore";
import { momentStore } from "../moments/momentStore";
import { makeMoment, MOMENT_ID, NOW } from "../../test/fixtures";
import type { SessionEvent } from "./contracts";
import { applySessionEvent } from "./applySessionEvent";

const ENVELOPE = { seq: 1, turnId: "turn-1", ts: NOW };

function momentCreated(): SessionEvent {
  return {
    name: "moment.created",
    ...ENVELOPE,
    payload: makeMoment(MOMENT_ID, 1, "Words as numbers"),
  };
}

beforeEach(() => {
  chatStore.setState({ items: [] });
  momentStore.setState({ moments: [], focusedId: null });
});

describe("applySessionEvent", () => {
  it("appends tutor.delta text to the chat", () => {
    applySessionEvent({ name: "tutor.delta", ...ENVELOPE, payload: { text: "Hello" } });
    expect(chatStore.getState().items).toEqual([
      { kind: "tutor", id: "chat-1", turnId: "turn-1", text: "Hello" },
    ]);
  });

  it("adds the moment to the panel and a figure card to the chat", () => {
    applySessionEvent(momentCreated());
    expect(momentStore.getState().moments).toHaveLength(1);
    expect(chatStore.getState().items).toEqual([
      { kind: "moment", id: "chat-1", momentId: MOMENT_ID, figNumber: 1, title: "Words as numbers" },
    ]);
  });

  it("does not duplicate a moment that arrives twice", () => {
    applySessionEvent(momentCreated());
    applySessionEvent(momentCreated());
    expect(momentStore.getState().moments).toHaveLength(1);
    expect(chatStore.getState().items).toHaveLength(1);
  });

  it("ignores events without a Phase 0 view effect", () => {
    applySessionEvent({ name: "tutor.interrupted", ...ENVELOPE, payload: { spokenUntil: 3 } });
    expect(chatStore.getState().items).toEqual([]);
    expect(momentStore.getState().moments).toEqual([]);
  });
});
