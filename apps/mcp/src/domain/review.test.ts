import { describe, expect, it } from "vitest";
import { isDue, scheduleReview } from "./review.js";

const AT = "2026-01-01T00:00:00.000Z";

describe("scheduleReview", () => {
  it("walks 3, 7, 21, 60 days and stays at 60", () => {
    const days = [0, 1, 2, 3, 4].map(
      (step) => (Date.parse(scheduleReview(step, AT, false).dueAt) - Date.parse(AT)) / 86_400_000,
    );
    expect(days).toEqual([3, 7, 21, 60, 60]);
    expect(scheduleReview(0, AT, false).reviewStep).toBe(1);
    expect(scheduleReview(3, AT, false).reviewStep).toBe(3);
  });
  it("halves the interval and keeps the rung after a tension", () => {
    const plan = scheduleReview(2, AT, true);
    expect(plan.reviewStep).toBe(2);
    expect(plan.dueAt).toBe("2026-01-11T12:00:00.000Z");
  });
});

describe("isDue", () => {
  it("compares with now", () => {
    expect(isDue(AT, new Date("2026-01-02"))).toBe(true);
    expect(isDue(AT, new Date("2025-12-31"))).toBe(false);
    expect(isDue(undefined, new Date())).toBe(false);
  });
});
