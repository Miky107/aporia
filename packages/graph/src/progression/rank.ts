import { daysBetween } from "../mastery/retention.js";
import type { FrontierRow } from "../ports/models.js";
import type { MasteryState } from "../mastery/types.js";

// Declarative weights of the progression ranking (readiness, novelty, spacing, plus the frontier score).
export const RANK_WEIGHTS = { readiness: 0.4, novelty: 0.2, spacing: 0.2, frontier: 0.2 } as const;
const STRETCH_READINESS = 0.5;
const DEFAULT_SPACING_DAYS = 3;

const NOVELTY: Readonly<Record<MasteryState, number>> = {
  not_introduced: 1,
  introduced: 0.75,
  practiced: 0.5,
  needs_review: 0.25,
  demonstrated: 0,
  consolidated: 0,
};

export interface RankedCandidate {
  readonly knId: string;
  readonly title: string;
  readonly state: MasteryState;
  readonly estimate: number;
  readonly stretch: boolean;
  readonly readiness: number;
  readonly novelty: number;
  readonly spacing: number;
  readonly rank: number;
}

// 1 when every prerequisite is held; a stretch candidate leans on one still-introduced prerequisite.
const readinessOf = (row: FrontierRow): number => (row.stretch ? STRETCH_READINESS : 1);

// Time since the learner last touched it, relative to its interval, saturating at 1 (never touched = 1).
function spacingOf(row: FrontierRow, now: Date): number {
  if (row.lastTouchedAt === null) {
    return 1;
  }
  const ratio = daysBetween(row.lastTouchedAt, now) / (row.intervalDays ?? DEFAULT_SPACING_DAYS);
  return Math.min(1, Math.max(0, ratio));
}

function rankOne(row: FrontierRow, now: Date): RankedCandidate {
  const readiness = readinessOf(row);
  const novelty = NOVELTY[row.state];
  const spacing = spacingOf(row, now);
  const rank =
    RANK_WEIGHTS.readiness * readiness +
    RANK_WEIGHTS.novelty * novelty +
    RANK_WEIGHTS.spacing * spacing +
    RANK_WEIGHTS.frontier * row.score;
  return { knId: row.knId, title: row.title, state: row.state, estimate: row.estimate, stretch: row.stretch, readiness, novelty, spacing, rank };
}

// Total order: rank desc, then knId asc, so equal inputs always yield the same list. O(n log n), n <= window.
export function rankCandidates(rows: readonly FrontierRow[], now: Date, k: number): RankedCandidate[] {
  return rows
    .map((row) => rankOne(row, now))
    .sort((a, b) => b.rank - a.rank || (a.knId < b.knId ? -1 : a.knId > b.knId ? 1 : 0))
    .slice(0, Math.max(0, k));
}
