import { EVIDENCE_KINDS, type Progression } from "@aporia/core/generated";
import { estimate, uncertainty } from "../mastery/beta.js";
import type { MasteryRow } from "../mastery/types.js";

type Counts = Progression["counts"];

// Only the contract's evidence kinds survive; internal keys (recentTension, outcomes, review) stay in the row.
function contractCounts(counts: Readonly<Record<string, number>>): Counts {
  const entries = EVIDENCE_KINDS.flatMap((kind) => {
    const value = counts[kind];
    return value === undefined ? [] : [[kind, Math.max(0, Math.trunc(value))] as const];
  });
  return Object.fromEntries(entries);
}

const iso = (date: Date | null): string | null => (date === null ? null : date.toISOString());

// MasteryRow -> Progression contract shape. Pure; `state` is whatever the engine derived.
export function toProgression(row: MasteryRow): Progression {
  return {
    knId: row.knId,
    alpha: row.alpha,
    beta: row.beta,
    estimate: estimate(row),
    uncertainty: uncertainty(row),
    state: row.state,
    counts: contractCounts(row.counts),
    lastTransferAt: iso(row.lastTransferAt),
    lastReviewAt: iso(row.lastReviewAt),
    nextReviewAt: iso(row.nextReviewAt),
    ...(row.intervalDays === null ? {} : { intervalDays: row.intervalDays }),
  };
}
