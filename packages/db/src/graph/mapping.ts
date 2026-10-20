import { MASTERY_STATES, type MasteryRow, type MasteryState } from "@aporia/graph";
import type { graphMastery } from "../schema/graph/mastery";

export function toMasteryState(value: string): MasteryState {
  return MASTERY_STATES.find((state) => state === value) ?? "introduced";
}

export function toGraphMastery(row: typeof graphMastery.$inferSelect): MasteryRow {
  return {
    knId: row.knId,
    alpha: row.alpha,
    beta: row.beta,
    state: toMasteryState(row.state),
    counts: row.counts,
    lastTransferAt: row.lastTransferAt,
    lastReviewAt: row.lastReviewAt,
    nextReviewAt: row.nextReviewAt,
    intervalDays: row.intervalDays,
    helpProfile: row.helpProfile,
  };
}
