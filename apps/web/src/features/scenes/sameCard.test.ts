import { describe, expect, it } from "vitest";

import type { SceneCard } from "../thread/threadScenes";
import { sameCard } from "./sameCard";

const notes: readonly never[] = [];

function card(text: string, streaming = false): SceneCard {
  return {
    kind: "card",
    key: "c1",
    figures: [],
    from: null,
    lead: null,
    current: true,
    entries: [
      { kind: "me", key: "m1", text: "why?", role: "answer", past: true },
      {
        kind: "say",
        key: "s1",
        text,
        question: null,
        streaming,
        notes,
        memory: null,
        past: false,
        open: false,
      },
    ],
  };
}

describe("sameCard", () => {
  it("treats a rebuilt card with equal fields as the same", () => {
    expect(sameCard(card("Look at the side."), card("Look at the side."))).toBe(true);
  });

  it("sees a streamed token and a change of state", () => {
    expect(sameCard(card("Look"), card("Look at"))).toBe(false);
    expect(sameCard(card("Look"), card("Look", true))).toBe(false);
    expect(sameCard(card("Look"), { ...card("Look"), current: false })).toBe(false);
  });
});
