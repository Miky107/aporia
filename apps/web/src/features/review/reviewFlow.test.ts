import { describe, expect, it } from "vitest";

import { INITIAL_FLOW, nextStepOf, reviewFlow } from "./reviewFlow";
import type { ReviewFlow } from "./reviewFlow";

const PROMPT = {
  itemId: "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2d",
  momentId: "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2e",
  conceptLabel: "Riemann sums",
  text: "What do the rectangles approximate?",
  dueAt: "2026-10-20T09:00:00Z",
};

function loaded(): ReviewFlow {
  return reviewFlow(INITIAL_FLOW, { type: "LOADED", prompt: PROMPT });
}

describe("nextStepOf", () => {
  it("answers a clarifying question on the same prompt", () => {
    expect(nextStepOf("clarify")).toBe("again");
  });

  it("goes to the next prompt after a follow-up or a move-on", () => {
    expect(nextStepOf("follow_up")).toBe("next");
    expect(nextStepOf("move_on")).toBe("next");
  });
});

describe("reviewFlow", () => {
  it("loads into the none state or a prompt", () => {
    expect(reviewFlow(INITIAL_FLOW, { type: "LOADED", prompt: null })).toEqual({ kind: "none" });
    expect(loaded()).toMatchObject({ kind: "prompt", phase: "answering", replied: null });
  });

  it("goes answering, sending, replied and back to answering on again", () => {
    const sending = reviewFlow(loaded(), { type: "SEND" });
    expect(sending).toMatchObject({ phase: "sending" });
    const reply = {
      itemId: PROMPT.itemId,
      mode: "clarify" as const,
      nextDueAt: "2026-10-20T10:00:00Z",
      reply: "Is it the width?",
    };
    const replied = reviewFlow(sending, { type: "REPLIED", answer: "area", reply });
    expect(replied).toMatchObject({
      phase: "replied",
      replied: { mode: "clarify", step: "again", reply: "Is it the width?", answer: "area" },
    });
    expect(reviewFlow(replied, { type: "AGAIN" })).toMatchObject({ phase: "answering" });
  });

  it("returns to answering with a message when sending fails", () => {
    const failed = reviewFlow(reviewFlow(loaded(), { type: "SEND" }), {
      type: "SEND_FAILED",
      error: "review.error.send",
    });
    expect(failed).toMatchObject({ phase: "answering", error: "review.error.send" });
  });

  it("ignores a second send while one is in flight, and prompt events outside a prompt", () => {
    const sending = reviewFlow(loaded(), { type: "SEND" });
    expect(reviewFlow(sending, { type: "SEND" })).toBe(sending);
    expect(reviewFlow({ kind: "none" }, { type: "AGAIN" })).toEqual({ kind: "none" });
  });
});

describe("reviewFlow with a challenge", () => {
  const CHALLENGE = {
    challengeId: "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c3a",
    threadId: "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c3f",
    conceptLabel: "Riemann sums",
    frame: "problem" as const,
    kind: "solve" as const,
    support: "independent" as const,
    problem: "Estimate the area with four rectangles.",
    dueAt: "2026-10-20T09:00:00Z",
  };
  const outcome = (mode: "clarify" | "follow_up") => ({
    challengeId: CHALLENGE.challengeId,
    reply: "Look at the right endpoints.",
    mode,
    guided: null,
    nextDueAt: "2026-10-27T09:00:00Z",
  });
  const sent = (): ReviewFlow =>
    reviewFlow(reviewFlow(INITIAL_FLOW, { type: "CHALLENGE_LOADED", challenge: CHALLENGE }), {
      type: "SEND",
    });

  it("goes back to answering on the same challenge after a clarifying reply", () => {
    const flow = reviewFlow(sent(), {
      type: "CHALLENGE_REPLIED",
      answer: "rectangles",
      outcome: outcome("clarify"),
    });
    expect(flow).toMatchObject({ kind: "challenge", phase: "answering", tries: 1 });
  });

  it("lets the person continue after any other reply", () => {
    const flow = reviewFlow(sent(), {
      type: "CHALLENGE_REPLIED",
      answer: "3.75",
      outcome: outcome("follow_up"),
    });
    expect(flow).toMatchObject({ kind: "challenge", phase: "replied" });
  });

  it("ignores a recall reply while a challenge is in focus", () => {
    const before = sent();
    const after = reviewFlow(before, {
      type: "REPLIED",
      answer: "x",
      reply: {
        itemId: CHALLENGE.challengeId,
        reply: "r",
        mode: "follow_up",
        nextDueAt: CHALLENGE.dueAt,
      },
    });
    expect(after).toBe(before);
  });
});
