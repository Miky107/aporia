import type { KnId } from "../mastery/types.js";

// One row of knowledge.prereq_closure seen from a concept: an ancestor `depth` hops away (1 = direct prerequisite).
export interface ClosureEntry {
  readonly knId: KnId;
  readonly depth: number;
}

// Closure entry joined with the learner's mastery of that ancestor (graph.mastery; absent row = never seen).
export interface PrereqState extends ClosureEntry {
  readonly estimate: number;
  readonly recentTension: number;
  readonly touchedAt: Date | null;
}

// The excerpt reads depth <= 3 (R-10 section 3.7); the table is materialised to depth 6.
export const EXCERPT_CLOSURE_DEPTH = 3;
export const MAX_CLOSURE_DEPTH = 6;
