// Spaced review (docs/DESIGN.md §5): 3, 7, 21 and 60 days after the last evidence; half the interval after a tension.

export const REVIEW_DAYS: readonly number[] = [3, 7, 21, 60];
const DAY_MS = 86_400_000;

export interface ReviewPlan {
  readonly reviewStep: number;
  readonly dueAt: string;
}

const intervalDays = (step: number): number =>
  REVIEW_DAYS[Math.min(step, REVIEW_DAYS.length - 1)] ?? 3;

/**
 * Next review after evidence at `at`. Evidence without tension moves one rung up the ladder; a tension keeps the
 * rung and halves its interval, so the concept comes back sooner.
 */
export function scheduleReview(step: number, at: string, tension: boolean): ReviewPlan {
  const reviewStep = tension ? step : Math.min(step + 1, REVIEW_DAYS.length - 1);
  const days = tension ? intervalDays(step) / 2 : intervalDays(step);
  return { reviewStep, dueAt: new Date(Date.parse(at) + days * DAY_MS).toISOString() };
}

/** True when a review date has passed. */
export const isDue = (dueAt: string | undefined, now: Date): boolean =>
  dueAt !== undefined && Date.parse(dueAt) <= now.getTime();
