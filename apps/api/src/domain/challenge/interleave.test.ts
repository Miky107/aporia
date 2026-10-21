import { describe, expect, it } from "vitest";
import { createReviewItem, type ReviewItem } from "../review/review-item.js";
import { createChallengeTrack } from "./challenge-track.js";
import { gatedDueAt, recallFor, upNextKind } from "./interleave.js";

const NOW = new Date("2026-10-20T09:00:00.000Z");
const DAY_MS = 86_400_000;

const track = createChallengeTrack({
  id: "c1",
  ownerId: "o1",
  threadId: "t1",
  conceptKey: "concept:slope",
  conceptLabel: "slope",
  momentId: "m1",
  now: NOW,
});

function recall(reps: number, dueInDays: number): ReviewItem {
  const item = createReviewItem({
    id: "r1",
    ownerId: "o1",
    threadId: "t1",
    momentId: "m1",
    conceptLabel: "slope",
    title: "Fig. 1",
    now: NOW,
  });
  return {
    ...item,
    card: { ...item.card, reps, state: reps > 0 ? "review" : "new" },
    dueAt: new Date(NOW.getTime() + dueInDays * DAY_MS),
  };
}

describe("recallFor", () => {
  it("matches the review item of the same moment, then of the same concept", () => {
    const item = recall(0, 1);
    expect(recallFor(track, [item])).toBe(item);
    expect(recallFor({ momentId: null, conceptLabel: "slope" }, [item])).toBe(item);
    expect(recallFor({ momentId: null, conceptLabel: "area" }, [item])).toBeNull();
  });
});

describe("gatedDueAt", () => {
  it("waits for recall to be solid before the first challenge", () => {
    const due = gatedDueAt(track, recall(0, 3));
    expect(due.getTime()).toBe(NOW.getTime() + 4 * DAY_MS);
  });

  it("does not gate once recall is solid or without a pinned figure", () => {
    expect(gatedDueAt(track, recall(2, 9))).toBe(track.dueAt);
    expect(gatedDueAt(track, null)).toBe(track.dueAt);
  });
});

describe("upNextKind", () => {
  const earlier = new Date(NOW.getTime() - DAY_MS);

  it("serves whichever is due when only one is", () => {
    expect(
      upNextKind({
        recallDue: true,
        challengeDue: false,
        lastRecallAt: null,
        lastChallengeAt: null,
      }),
    ).toBe("recall");
    expect(
      upNextKind({
        recallDue: false,
        challengeDue: true,
        lastRecallAt: null,
        lastChallengeAt: null,
      }),
    ).toBe("challenge");
    expect(
      upNextKind({
        recallDue: false,
        challengeDue: false,
        lastRecallAt: null,
        lastChallengeAt: null,
      }),
    ).toBeNull();
  });

  it("alternates when both are due", () => {
    expect(
      upNextKind({
        recallDue: true,
        challengeDue: true,
        lastRecallAt: null,
        lastChallengeAt: null,
      }),
    ).toBe("recall");
    expect(
      upNextKind({ recallDue: true, challengeDue: true, lastRecallAt: NOW, lastChallengeAt: null }),
    ).toBe("challenge");
    expect(
      upNextKind({
        recallDue: true,
        challengeDue: true,
        lastRecallAt: NOW,
        lastChallengeAt: earlier,
      }),
    ).toBe("challenge");
    expect(
      upNextKind({
        recallDue: true,
        challengeDue: true,
        lastRecallAt: earlier,
        lastChallengeAt: NOW,
      }),
    ).toBe("recall");
  });
});
