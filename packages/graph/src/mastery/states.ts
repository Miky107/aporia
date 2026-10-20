import { estimate, uncertainty } from "./beta.js";
import { daysBetween } from "./retention.js";
import type { EvidenceOutcome, MasteryRow, MasteryState } from "./types.js";

// SPEC-06 progression in rank order; needs_review ranks like practiced for prerequisite purposes.
const RANK: Readonly<Record<MasteryState, number>> = {
  not_introduced: 0,
  introduced: 1,
  practiced: 2,
  needs_review: 2,
  demonstrated: 3,
  consolidated: 4,
};

export const DEMONSTRATED_MIN_ESTIMATE = 0.7;
export const DEMONSTRATED_MAX_UNCERTAINTY = 0.25;
export const CONSOLIDATION_GAP_DAYS = 7;

export function stateRank(state: MasteryState): number {
  return RANK[state];
}

function count(row: Pick<MasteryRow, "counts">, key: string): number {
  return row.counts[key] ?? 0;
}

function isDemonstrated(row: MasteryRow): boolean {
  return (
    count(row, "solve") >= 1 &&
    count(row, "justify") >= 1 &&
    estimate(row) >= DEMONSTRATED_MIN_ESTIMATE &&
    uncertainty(row) <= DEMONSTRATED_MAX_UNCERTAINTY
  );
}

function isConsolidated(row: MasteryRow): boolean {
  return (
    count(row, "transfer") >= 1 &&
    row.lastTransferAt !== null &&
    row.lastReviewAt !== null &&
    daysBetween(row.lastTransferAt, row.lastReviewAt) >= CONSOLIDATION_GAP_DAYS
  );
}

// State implied by the evidence alone (ignores the previous state).
export function stateFromEvidence(row: MasteryRow): MasteryState {
  const demonstrated = isDemonstrated(row);
  if (demonstrated && isConsolidated(row)) {
    return "consolidated";
  }
  if (demonstrated) {
    return "demonstrated";
  }
  return count(row, "solve") + count(row, "interpret") >= 1 ? "practiced" : "introduced";
}

function higher(a: MasteryState, b: MasteryState): MasteryState {
  return RANK[a] >= RANK[b] ? a : b;
}

// Never regresses to not_introduced; a tension on a mastered concept flags it for review instead of lowering it.
export function nextState(previous: MasteryState, updated: MasteryRow, outcome: EvidenceOutcome): MasteryState {
  const implied = stateFromEvidence(updated);
  if (outcome === "tension" && RANK[previous] >= RANK.demonstrated) {
    return "needs_review";
  }
  if (previous === "needs_review") {
    return outcome === "consistent" ? higher(implied, "practiced") : "needs_review";
  }
  return higher(implied, previous === "not_introduced" ? "introduced" : previous);
}
