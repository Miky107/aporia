import { type Posterior, PRIOR } from "./beta.js";
import { daysBetween, REVIEW_LADDER_DAYS } from "./retention.js";
import type { MasteryRow } from "./types.js";

// Forgetting: pseudo-counts above the prior shrink exponentially once a review is overdue.
// Half-life equals the scheduled interval (or the first rung), so a well-spaced concept forgets slowly.
const DEFAULT_HALF_LIFE_DAYS = REVIEW_LADDER_DAYS[0] * 2;

export function retentionFactor(overdueDays: number, halfLifeDays: number): number {
  return overdueDays <= 0 ? 1 : Math.pow(0.5, overdueDays / Math.max(halfLifeDays, 1));
}

// Pure and read-side only: it never rewrites the stored posterior, it answers "what do we believe now".
// Bounds: prior <= alpha', beta' <= alpha, beta; the mean drifts toward 0.5 and uncertainty grows.
export function decayPosterior(row: Pick<MasteryRow, "alpha" | "beta" | "nextReviewAt" | "intervalDays">, now: Date): Posterior {
  if (row.nextReviewAt === null) {
    return { alpha: row.alpha, beta: row.beta };
  }
  const factor = retentionFactor(daysBetween(row.nextReviewAt, now), row.intervalDays ?? DEFAULT_HALF_LIFE_DAYS);
  return { alpha: PRIOR + (row.alpha - PRIOR) * factor, beta: PRIOR + (row.beta - PRIOR) * factor };
}
