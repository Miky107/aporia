import { estimate } from "../mastery/beta.js";
import type { KnId, MasteryRow } from "../mastery/types.js";
import type { FrontierContext, ScopeEntry } from "./types.js";

// R-10 section 3.3 weights (declarative; versioned with the projector).
export const FRONTIER_WEIGHTS = {
  gap: 0.35,
  mandatory: 0.25,
  unlocks: 0.15,
  relevance: 0.15,
  tension: 0.1,
} as const;
const TENSION_SATURATION = 3;
const AUTHOR_ORDER_EPSILON = 1e-6;

export function frontierScore(row: MasteryRow | undefined, entry: ScopeEntry, context: FrontierContext, knId: KnId): number {
  const gap = 1 - (row === undefined ? 0.5 : estimate(row));
  const unlocks = context.maxUnlocks > 0 ? entry.unlocks / context.maxUnlocks : 0;
  const tension = Math.min(1, (row?.counts["recentTension"] ?? 0) / TENSION_SATURATION);
  const relevance = context.threadKns.has(knId) ? 1 : 0;
  return (
    FRONTIER_WEIGHTS.gap * gap +
    FRONTIER_WEIGHTS.mandatory * (entry.mandatory ? 1 : 0) +
    FRONTIER_WEIGHTS.unlocks * unlocks +
    FRONTIER_WEIGHTS.relevance * relevance -
    FRONTIER_WEIGHTS.tension * tension -
    entry.authorOrder * AUTHOR_ORDER_EPSILON
  );
}
