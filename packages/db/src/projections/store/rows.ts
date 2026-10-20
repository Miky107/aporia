import { type SQL, inArray } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { graphMastery } from "../../schema/graph/mastery";
import { MASTERY_STATES, type MasteryRow, type MasteryState } from "../types";

type MasteryDbRow = typeof graphMastery.$inferSelect;

function toState(value: string): MasteryState {
  return MASTERY_STATES.find((state) => state === value) ?? "introduced";
}

export function toMasteryRow(row: MasteryDbRow): MasteryRow {
  return {
    knId: row.knId,
    alpha: row.alpha,
    beta: row.beta,
    state: toState(row.state),
    counts: row.counts,
    lastTransferAt: row.lastTransferAt,
    lastReviewAt: row.lastReviewAt,
    nextReviewAt: row.nextReviewAt,
    intervalDays: row.intervalDays,
    helpProfile: row.helpProfile,
  };
}

// drizzle's inArray rejects empty lists; an empty list simply matches nothing.
export function anyOf(column: PgColumn, values: readonly string[]): SQL | undefined {
  return values.length === 0 ? undefined : inArray(column, [...values]);
}

export function groupBy<K, V>(pairs: readonly (readonly [K, V])[]): Map<K, V[]> {
  const grouped = new Map<K, V[]>();
  for (const [key, value] of pairs) {
    grouped.set(key, [...(grouped.get(key) ?? []), value]);
  }
  return grouped;
}
