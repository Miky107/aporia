import type { CostLedger, LedgerEntry } from "../ports/stores.js";

export interface MemoryLedger extends CostLedger {
  readonly entries: () => readonly LedgerEntry[];
  readonly totalMicroUsd: () => number;
}

function addTo(totals: Map<string, number>, key: string, amount: number): void {
  totals.set(key, (totals.get(key) ?? 0) + amount);
}

/** In-memory ledger, unique on `(invocationId, attemptN)`. Session totals are kept as entries arrive. */
export function createMemoryLedger(): MemoryLedger {
  const rows = new Map<string, LedgerEntry>();
  const bySession = new Map<string, number>();
  return {
    record: (entry) => {
      const key = `${entry.invocationId}#${String(entry.attemptN)}`;
      const replaced = rows.get(key);
      rows.set(key, entry);
      if (replaced !== undefined) addTo(bySession, replaced.sessionId, -replaced.costMicroUsd);
      addTo(bySession, entry.sessionId, entry.costMicroUsd);
      return Promise.resolve();
    },
    spentMicroUsd: (sessionId) => Promise.resolve(bySession.get(sessionId) ?? 0),
    entries: () => [...rows.values()],
    totalMicroUsd: () => [...rows.values()].reduce((sum, e) => sum + e.costMicroUsd, 0),
  };
}
