import type { KnId, MasteryRow } from "../mastery/types.js";

// Row of knowledge.contract_scope; `unlocks` is precomputed at publish time.
export interface ScopeEntry {
  readonly authorOrder: number;
  readonly mandatory: boolean;
  readonly unlocks: number;
}

export type MasteryView = ReadonlyMap<KnId, MasteryRow>;

// Everything the frontier needs, preloaded for the touched concepts only.
export interface FrontierContext {
  readonly learnerId: string;
  readonly contractId: string | null;
  readonly scope: ReadonlyMap<KnId, ScopeEntry>;
  readonly prereqs: ReadonlyMap<KnId, readonly KnId[]>;
  readonly maxUnlocks: number;
  // Concepts that already have evidence in the current thread (goal relevance).
  readonly threadKns: ReadonlySet<KnId>;
}
