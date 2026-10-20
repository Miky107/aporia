import type { EvidenceOutcome } from "./types.js";

// R-10 section 3.1 / SPEC-08: review ladder in days, shrunk by uncertainty, halved after a tension.
export const REVIEW_LADDER_DAYS = [3, 7, 21, 60, 120] as const;
export const MS_PER_DAY = 86_400_000;
const FIRST_INTERVAL_DAYS = REVIEW_LADDER_DAYS[0];
const LAST_INTERVAL_DAYS = REVIEW_LADDER_DAYS[REVIEW_LADDER_DAYS.length - 1] ?? 120;

export function nextIntervalDays(previous: number | null, outcome: EvidenceOutcome): number {
  const current = previous ?? 0;
  if (outcome === "tension") {
    return Math.max(1, (previous ?? FIRST_INTERVAL_DAYS) / 2);
  }
  const rung =
    outcome === "partial"
      ? REVIEW_LADDER_DAYS.find((days) => days >= current)
      : REVIEW_LADDER_DAYS.find((days) => days > current);
  return rung ?? LAST_INTERVAL_DAYS;
}

export function nextReviewAt(now: Date, intervalDays: number, uncertaintyValue: number): Date {
  const shrink = Math.min(1, Math.max(0, 1 - uncertaintyValue));
  return new Date(now.getTime() + intervalDays * shrink * MS_PER_DAY);
}

export function daysBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / MS_PER_DAY;
}
