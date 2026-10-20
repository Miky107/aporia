import { uncertainty, updatePosterior } from "./beta.js";
import { nextIntervalDays, nextReviewAt } from "./retention.js";
import { nextState } from "./states.js";
import type { EvidenceEvent, KnId, MasteryRow, MasteryState } from "./types.js";

export function emptyMastery(knId: KnId): MasteryRow {
  return {
    knId,
    alpha: 1,
    beta: 1,
    state: "not_introduced",
    counts: {},
    lastTransferAt: null,
    lastReviewAt: null,
    nextReviewAt: null,
    intervalDays: null,
    helpProfile: null,
  };
}

const HELP_ALPHA = 0.3;
const TENSION_DECAY = 0.5;

function bump(counts: Readonly<Record<string, number>>, key: string): Record<string, number> {
  return { ...counts, [key]: (counts[key] ?? 0) + 1 };
}

function updateCounts(counts: Readonly<Record<string, number>>, evidence: EvidenceEvent): Record<string, number> {
  if (evidence.outcome === "inconclusive") {
    return { ...counts };
  }
  const withKind = bump(bump(counts, evidence.kind), evidence.outcome);
  const tension = withKind["recentTension"] ?? 0;
  return { ...withKind, recentTension: evidence.outcome === "tension" ? tension + 1 : tension * TENSION_DECAY };
}

// Exponential moving average of the help level per evidence kind.
function updateHelp(profile: MasteryRow["helpProfile"], evidence: EvidenceEvent): Record<string, number> {
  const previous = profile?.[evidence.kind] ?? evidence.helpLevel;
  return { ...profile, [evidence.kind]: previous + HELP_ALPHA * (evidence.helpLevel - previous) };
}

function schedule(row: MasteryRow, evidence: EvidenceEvent, state: MasteryState): Pick<MasteryRow, "intervalDays" | "nextReviewAt"> {
  if (state === "not_introduced" || state === "introduced" || evidence.outcome === "inconclusive") {
    return { intervalDays: row.intervalDays, nextReviewAt: row.nextReviewAt };
  }
  const intervalDays = nextIntervalDays(row.intervalDays, evidence.outcome);
  return { intervalDays, nextReviewAt: nextReviewAt(evidence.at, intervalDays, uncertainty(row)) };
}

// Pure, O(1): folds one evidence event into a mastery row (posterior, counts, state, retention schedule).
export function applyEvidence(row: MasteryRow, evidence: EvidenceEvent): MasteryRow {
  const counted: MasteryRow = {
    ...row,
    ...updatePosterior(row, evidence),
    counts: updateCounts(row.counts, evidence),
    helpProfile: updateHelp(row.helpProfile, evidence),
    lastTransferAt: evidence.kind === "transfer" && evidence.outcome === "consistent" ? evidence.at : row.lastTransferAt,
    lastReviewAt: evidence.kind === "review" && evidence.outcome !== "inconclusive" ? evidence.at : row.lastReviewAt,
  };
  const state = nextState(row.state, counted, evidence.outcome);
  return { ...counted, state, ...schedule(counted, evidence, state) };
}
