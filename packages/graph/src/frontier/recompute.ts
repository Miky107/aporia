import type { GraphDelta } from "../delta.js";
import type { KnId } from "../mastery/types.js";
import { candidacy } from "./candidacy.js";
import { frontierScore } from "./score.js";
import type { FrontierContext, MasteryView } from "./types.js";

function rowFor(context: FrontierContext, mastery: MasteryView, knId: KnId, contractId: string): GraphDelta {
  const { learnerId } = context;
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

// Concepts whose frontier row can change after an event: each touched concept and its direct dependents.
export function affectedConcepts(touched: readonly KnId[], dependents: ReadonlyMap<KnId, readonly KnId[]>): KnId[] {
  return [...new Set(touched.flatMap((knId) => [knId, ...(dependents.get(knId) ?? [])]))];
}

// Recomputes only the given concepts, O(|knIds|); never scans the scope.
export function recomputeFrontier(context: FrontierContext, mastery: MasteryView, knIds: readonly KnId[]): GraphDelta[] {
  const { contractId } = context;
  if (contractId === null) {
    return [];
  }
  return knIds.filter((knId) => context.scope.has(knId)).map((knId) => rowFor(context, mastery, knId, contractId));
}
