import { describe, expect, it } from "vitest";

import { addMomentCard, appendTutorDelta, appendUserMessage } from "./chatModel";

describe("appendUserMessage", () => {
  it("appends a user item with a sequential id", () => {
    expect(appendUserMessage([], "hello")).toEqual([{ kind: "user", id: "chat-1", text: "hello" }]);
  });
});

describe("appendTutorDelta", () => {
  it("starts a tutor item for a new turn", () => {
    expect(appendTutorDelta([], "turn-1", "Hello")).toEqual([
      { kind: "tutor", id: "chat-1", turnId: "turn-1", text: "Hello" },
    ]);
  });

  it("merges consecutive deltas of the same turn", () => {
    const first = appendTutorDelta([], "turn-1", "Hello");
    expect(appendTutorDelta(first, "turn-1", ", how are you?")).toEqual([
      { kind: "tutor", id: "chat-1", turnId: "turn-1", text: "Hello, how are you?" },
    ]);
  });

  it("separates a sentence that follows a finished one with a space", () => {
    const first = appendTutorDelta([], "turn-1", "Think about it.");
    const items = appendTutorDelta(first, "turn-1", "What do you expect?");
    expect(items[0]).toMatchObject({ text: "Think about it. What do you expect?" });
  });

  it("keeps mid-sentence chunks and leading punctuation glued", () => {
    const first = appendTutorDelta([], "turn-1", "The value is 3.");
    expect(appendTutorDelta(first, "turn-1", "14")[0]).toMatchObject({ text: "The value is 3.14" });
    const quoted = appendTutorDelta([], "turn-1", 'He said "go."');
    expect(appendTutorDelta(quoted, "turn-1", " Then left.")[0]).toMatchObject({ text: 'He said "go." Then left.' });
  });

  it("starts a new item when the turn changes", () => {
    const first = appendTutorDelta([], "turn-1", "Uno");
    expect(appendTutorDelta(first, "turn-2", "Dos")).toHaveLength(2);
  });

  it("does not merge a delta into an earlier user message", () => {
    const items = appendTutorDelta(appendUserMessage([], "hello"), "turn-1", "Hello");
    expect(items.map((item) => item.kind)).toEqual(["user", "tutor"]);
  });
});

describe("addMomentCard", () => {
  const card = { momentId: "m-1", figNumber: 1, title: "Words as numbers" };

  it("adds a moment item with the figure number and title", () => {
    expect(addMomentCard([], card)).toEqual([{ kind: "moment", id: "chat-1", ...card }]);
  });

  it("ignores a repeated momentId", () => {
    const once = addMomentCard([], card);
    expect(addMomentCard(once, card)).toBe(once);
  });
});
