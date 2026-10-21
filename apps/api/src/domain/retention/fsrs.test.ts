import { describe, expect, it } from "vitest";
import {
  FSRS_GRADE,
  FSRS_WEIGHTS,
  initialCard,
  intervalFor,
  retrievability,
  schedule,
  type FsrsCard,
} from "./fsrs.js";

const NOW = new Date("2026-10-20T09:00:00.000Z");
const DAY_MS = 86_400_000;

function reviewedCard(overrides: Partial<FsrsCard>): FsrsCard {
  return {
    stability: 5,
    difficulty: 5,
    state: "review",
    reps: 3,
    lapses: 0,
    lastReviewAt: new Date(NOW.getTime() - 5 * DAY_MS),
    ...overrides,
  };
}

describe("initialCard", () => {
  it("starts as a new card that has never been reviewed", () => {
    expect(initialCard()).toEqual({
      stability: 0,
      difficulty: 0,
      state: "new",
      reps: 0,
      lapses: 0,
      lastReviewAt: null,
    });
  });
});

describe("retrievability", () => {
  it("is zero for a card never reviewed", () => {
    expect(retrievability(initialCard(), NOW)).toBe(0);
  });

  it("is 0.9 after exactly one stability interval", () => {
    const card = reviewedCard({
      stability: 10,
      lastReviewAt: new Date(NOW.getTime() - 10 * DAY_MS),
    });
    expect(retrievability(card, NOW)).toBeCloseTo(0.9, 6);
  });

  it("is 1 at the instant of review and falls as time passes", () => {
    const card = reviewedCard({ lastReviewAt: NOW });
    expect(retrievability(card, NOW)).toBeCloseTo(1, 6);
    expect(retrievability(card, new Date(NOW.getTime() + 20 * DAY_MS))).toBeLessThan(0.9);
  });
});

describe("intervalFor", () => {
  it("equals the stability when the requested retention is 0.9", () => {
    expect(intervalFor(3.1262)).toBe(3);
    expect(intervalFor(30)).toBe(30);
  });

  it("is never less than one day", () => {
    expect(intervalFor(0.01)).toBe(1);
  });

  it("grows with stability", () => {
    expect(intervalFor(10)).toBeGreaterThan(intervalFor(4));
  });
});

describe("schedule", () => {
  it("uses the initial stability of the grade on the first review", () => {
    const { card, dueAt } = schedule(initialCard(), FSRS_GRADE.good, NOW);
    expect(card.stability).toBeCloseTo(FSRS_WEIGHTS[2], 6);
    expect(card.state).toBe("review");
    expect(card.reps).toBe(1);
    expect(card.lastReviewAt).toEqual(NOW);
    expect(dueAt.getTime()).toBe(NOW.getTime() + 3 * DAY_MS);
  });

  it("moves a new card that fails into learning, not relearning", () => {
    const { card } = schedule(initialCard(), FSRS_GRADE.again, NOW);
    expect(card.state).toBe("learning");
    expect(card.lapses).toBe(0);
  });

  it("counts a lapse and moves a reviewed card to relearning on Again", () => {
    const { card, dueAt } = schedule(reviewedCard({}), FSRS_GRADE.again, NOW);
    expect(card.state).toBe("relearning");
    expect(card.lapses).toBe(1);
    expect(dueAt.getTime()).toBeGreaterThanOrEqual(NOW.getTime() + DAY_MS);
  });

  it("keeps a passing review in the review state", () => {
    const { card } = schedule(reviewedCard({ state: "relearning" }), FSRS_GRADE.hard, NOW);
    expect(card.state).toBe("review");
    expect(card.lapses).toBe(0);
  });

  it("does not mutate the input card", () => {
    const card = reviewedCard({});
    const snapshot = { ...card };
    schedule(card, FSRS_GRADE.good, NOW);
    expect(card).toEqual(snapshot);
  });
});

describe("schedule ordering and bounds", () => {
  it("orders stability Hard < Good < Easy for the same reviewed card", () => {
    const card = reviewedCard({});
    const hard = schedule(card, FSRS_GRADE.hard, NOW).card.stability;
    const good = schedule(card, FSRS_GRADE.good, NOW).card.stability;
    const easy = schedule(card, FSRS_GRADE.easy, NOW).card.stability;
    expect(hard).toBeLessThan(good);
    expect(good).toBeLessThan(easy);
  });

  it("never raises stability on a lapse", () => {
    const card = reviewedCard({ stability: 200, difficulty: 2 });
    expect(schedule(card, FSRS_GRADE.again, NOW).card.stability).toBeLessThanOrEqual(200);
  });

  it("orders difficulty Again > Hard > Good > Easy on a first review", () => {
    const difficulty = (grade: 1 | 2 | 3 | 4): number =>
      schedule(initialCard(), grade, NOW).card.difficulty;
    expect(difficulty(FSRS_GRADE.again)).toBeGreaterThan(difficulty(FSRS_GRADE.hard));
    expect(difficulty(FSRS_GRADE.hard)).toBeGreaterThan(difficulty(FSRS_GRADE.good));
    expect(difficulty(FSRS_GRADE.good)).toBeGreaterThan(difficulty(FSRS_GRADE.easy));
  });

  it("keeps difficulty within 1 to 10 across long sequences", () => {
    let card = initialCard();
    let instant = NOW;
    const grades = [1, 1, 1, 4, 4, 4, 4, 1] as const;
    for (let round = 0; round < 40; round += 1) {
      const grade = grades[round % grades.length] ?? FSRS_GRADE.good;
      const result = schedule(card, grade, instant);
      card = result.card;
      instant = result.dueAt;
      expect(card.difficulty).toBeGreaterThanOrEqual(1);
      expect(card.difficulty).toBeLessThanOrEqual(10);
    }
  });
});
