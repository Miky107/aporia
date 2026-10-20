import { estimate, stateRank } from "@aporia/graph";
import type { Delta, KnId, MasteryRow, ProjectionContext, ScopeEntry } from "./types";

// R-10 section 3.3 weights.
const W_GAP = 0.35;
const W_MANDATORY = 0.25;
const W_UNLOCKS = 0.15;
const W_RELEVANCE = 0.15;
const W_TENSION = 0.1;
const TENSION_SATURATION = 3;
const AUTHOR_ORDER_EPSILON = 1e-6;
const DEMONSTRATED_RANK = 2.5;
const PRACTICED_RANK = 2;
const INTRODUCED_RANK = 1;

type MasteryView = ReadonlyMap<KnId, MasteryRow>;

function rankOf(mastery: MasteryView, knId: KnId): number {
  const row = mastery.get(knId);
  return row === undefined ? 0 : stateRank(row.state);
}

// null = not a candidate; otherwise whether it is a stretch (exactly one prerequisite only at "introduced").
function candidacy(mastery: MasteryView, knId: KnId, prereqs: readonly KnId[]): { stretch: boolean } | null {
  if (rankOf(mastery, knId) >= DEMONSTRATED_RANK) {
    return null;
  }
  const ranks = prereqs.map((id) => rankOf(mastery, id));
  const weak = ranks.filter((rank) => rank < PRACTICED_RANK);
  if (weak.length === 0) {
    return { stretch: false };
  }
  return weak.length === 1 && weak[0] === INTRODUCED_RANK ? { stretch: true } : null;
}

export function frontierScore(row: MasteryRow | undefined, entry: ScopeEntry, context: ProjectionContext, knId: KnId): number {
  const gap = 1 - (row === undefined ? 0.5 : estimate(row));
  const unlocks = context.maxUnlocks > 0 ? entry.unlocks / context.maxUnlocks : 0;
  const tension = Math.min(1, (row?.counts["recentTension"] ?? 0) / TENSION_SATURATION);
  const relevance = context.threadKns.has(knId) ? 1 : 0;
  return (
    W_GAP * gap +
    W_MANDATORY * (entry.mandatory ? 1 : 0) +
    W_UNLOCKS * unlocks +
    W_RELEVANCE * relevance -
    W_TENSION * tension -
    entry.authorOrder * AUTHOR_ORDER_EPSILON
  );
}

function rowFor(context: ProjectionContext, mastery: MasteryView, knId: KnId, contractId: string): Delta {
  const learnerId = context.event.learnerId;
  const entry = context.scope.get(knId);
  const verdict = entry === undefined ? null : candidacy(mastery, knId, context.prereqs.get(knId) ?? []);
  if (entry === undefined || verdict === null) {
    return { op: "DropFrontier", learnerId, contractId, knId };
  }
  const row = mastery.get(knId);
  return {
    op: "UpsertFrontier",
    learnerId,
    contractId,
    knId,
    score: frontierScore(row, entry, context, knId),
    stretch: verdict.stretch,
    reason: { state: row?.state ?? "not_introduced", mandatory: entry.mandatory, unlocks: entry.unlocks },
  };
}

// Recomputes only the given concepts (the touched one and its direct dependents), O(|knIds|).
export function recomputeFrontier(context: ProjectionContext, mastery: MasteryView, knIds: readonly KnId[]): Delta[] {
  const { contractId } = context;
  if (contractId === null) {
    return [];
  }
  return knIds.filter((knId) => context.scope.has(knId)).map((knId) => rowFor(context, mastery, knId, contractId));
}
