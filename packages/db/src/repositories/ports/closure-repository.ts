export interface ClosureEntry {
  readonly knId: string;
  readonly depth: number;
}

// Reader over knowledge.prereq_closure: one indexed range scan, never a recursive query.
export interface ClosureRepository {
  currentVersion(): Promise<number | null>;
  // Transitive prerequisites of a concept (nearest first), at most `limit` (default LIMITS.listPage).
  ancestors(knId: string, limit?: number): Promise<ClosureEntry[]>;
  // Concepts that transitively depend on the given one.
  descendants(knId: string, limit?: number): Promise<ClosureEntry[]>;
}
