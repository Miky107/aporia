import { describe, expect, it } from "vitest";
import { FSRS_GRADE } from "../retention/fsrs.js";
import { createReviewItem, isDue, rescheduled } from "./review-item.js";

const NOW = new Date("2026-10-20T09:00:00.000Z");
const DAY_MS = 86_400_000;

function newItem() {
  return createReviewItem({
    id: "r1",
    ownerId: "o1",
    threadId: "t1",
    momentId: "m1",
    conceptLabel: "moment:m1",
    title: "Fig. 3",
    now: NOW,
  });
}

describe("createReviewItem", () => {
  it("starts unprepared and due one day after creation", () => {
    const item = newItem();
    expect(item.prompt).toBeNull();
    expect(item.dueAt.getTime()).toBe(NOW.getTime() + DAY_MS);
    expect(item.card.reps).toBe(0);
  });

  it("is not due on the day it was created", () => {
    expect(isDue(newItem(), NOW)).toBe(false);
  });
});

describe("isDue", () => {
  it("is due at the due instant and after", () => {
    const item = newItem();
    expect(isDue(item, item.dueAt)).toBe(true);
    expect(isDue(item, new Date(item.dueAt.getTime() + 1))).toBe(true);
  });
});

describe("rescheduled", () => {
  it("moves the due date forward and counts the repetition", () => {
    const item = newItem();
    const later = new Date(item.dueAt.getTime());
    const next = rescheduled(item, FSRS_GRADE.good, later);
    expect(next.dueAt.getTime()).toBeGreaterThan(later.getTime());
    expect(next.card.reps).toBe(1);
  });

  it("does not mutate the input item", () => {
    const item = newItem();
    rescheduled(item, FSRS_GRADE.good, item.dueAt);
    expect(item.card.reps).toBe(0);
  });
});
