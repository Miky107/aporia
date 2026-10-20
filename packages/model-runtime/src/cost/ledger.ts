import type { CostLedger, LedgerEntry } from "../ports/stores.js";

export interface MemoryLedger extends CostLedger {
  readonly entries: () => readonly LedgerEntry[];
  readonly totalMicroUsd: () => number;
}

/** In-memory ledger, unique on `(invocationId, attemptN)`. */
export function createMemoryLedger(): MemoryLedger {
  const rows = new Map<string, LedgerEntry>();
  return {
    record: (entry) => {
      rows.set(`${entry.invocationId}#${String(entry.attemptN)}`, entry);
      return Promise.resolve();
    },
    entries: () => [...rows.values()],
    totalMicroUsd: () => [...rows.values()].reduce((sum, e) => sum + e.costMicroUsd, 0),
  };
}
