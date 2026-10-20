import { nodeId } from "../ids.js";
import { affectedConcepts, recomputeFrontier } from "../frontier/recompute.js";
import type { AddEdge, AddEvidence, AddNode, GraphDelta, Invalidate, UpsertMastery } from "../delta.js";
import { evidenceWeight } from "../mastery/beta.js";
import type { EvidenceEvent, KnId, MasteryRow } from "../mastery/types.js";
import { applyEvidence, emptyMastery } from "../mastery/update.js";
import { advanceRepair } from "../misconception/repair.js";
import type { EventProjector, ProjectableEvent, ProjectionState } from "../ports/projection.js";
import { readNumber, readOutcome, readString, readStrings } from "./payload.js";

const MAX_HELP_LEVEL = 3;

function evidenceOf(event: ProjectableEvent): EvidenceEvent {
  const { payload } = event;
  return {
    kind: readString(payload, "kind") ?? "solve",
    outcome: readOutcome(payload),
    weight: readNumber(payload, "weight", 1),
    confidence: readNumber(payload, "confidence", 1),
    helpLevel: Math.min(MAX_HELP_LEVEL, Math.max(0, readNumber(payload, "helpLevel", 0))),
    at: event.ts,
  };
}

function evidenceRow(event: ProjectableEvent, evidence: EvidenceEvent, knIds: readonly KnId[]): AddEvidence {
  return {
    op: "AddEvidence",
    learnerId: event.learnerId,
    eventId: event.id,
    knIds,
    threadId: event.threadId,
    sessionId: event.sessionId,
    momentId: readString(event.payload, "momentId"),
    itemHash: readString(event.payload, "itemHash"),
    kind: evidence.kind,
    outcome: evidence.outcome,
    weight: evidence.weight,
    confidence: evidence.confidence,
    helpLevel: evidence.helpLevel,
    createdAt: event.ts,
  };
}

// R-10 section 2.6: evidence node (ordinal 0) plus one `evidences` edge per concept (ordinals 1..n).
function historyDeltas(event: ProjectableEvent, evidence: EvidenceEvent, knIds: readonly KnId[]): GraphDelta[] {
  const base = { learnerId: event.learnerId, origin: "aporia", sourceEventId: event.id, aiInvocationId: null, tValid: event.ts };
  const node: AddNode = {
    ...base,
    op: "AddNode",
    id: nodeId(event.id, 0),
    threadId: event.threadId,
    nodeKind: "evidence",
    title: `${evidence.kind}:${evidence.outcome}`,
    body: { kind: evidence.kind, outcome: evidence.outcome, helpLevel: evidence.helpLevel },
    confidence: evidence.confidence,
  };
  const edges = knIds.map((knId, index): AddEdge => ({
    ...base,
    op: "AddEdge",
    id: nodeId(event.id, index + 1),
    edgeKind: "evidences",
    fromId: node.id,
    toId: null,
    toKnId: knId,
    weight: evidenceWeight(evidence),
    polarity: evidence.outcome,
    confidence: evidence.confidence,
  }));
  return [node, ...edges];
}

// Distinct representation of this evidence; falls back to its kind when the event names none.
function representationOf(event: ProjectableEvent, evidence: EvidenceEvent): string {
  return readString(event.payload, "representation") ?? evidence.kind;
}

// Closes (t_invalid) every open hold whose repair completed with this evidence.
function repairs(event: ProjectableEvent, state: ProjectionState, evidence: EvidenceEvent, knIds: readonly KnId[]): Invalidate[] {
  const representation = representationOf(event, evidence);
  const touched = new Set(knIds);
  return state.openHolds
    .filter((hold) => touched.has(hold.conceptId))
    .filter((hold) => advanceRepair(hold, { conceptId: hold.conceptId, representation, consistent: evidence.outcome === "consistent" }).repaired)
    .map((hold) => ({ op: "Invalidate", learnerId: event.learnerId, target: "edge", id: hold.holdId, at: event.ts }));
}

function masteryDeltas(event: ProjectableEvent, state: ProjectionState, evidence: EvidenceEvent, knIds: readonly KnId[]) {
  const updated = new Map<KnId, MasteryRow>(state.mastery);
  const upserts = knIds.map((knId): UpsertMastery => {
    const row = applyEvidence(state.mastery.get(knId) ?? emptyMastery(knId), evidence);
    updated.set(knId, row);
    return { op: "UpsertMastery", learnerId: event.learnerId, eventId: event.id, at: event.ts, row };
  });
  return { upserts, updated };
}

function apply(event: ProjectableEvent, state: ProjectionState): readonly GraphDelta[] {
  const knIds = [...new Set(readStrings(event.payload, "knIds"))];
  if (knIds.length === 0) {
    return [];
  }
  const evidence = evidenceOf(event);
  const { upserts, updated } = masteryDeltas(event, state, evidence, knIds);
  const frontier = recomputeFrontier({ ...state, learnerId: event.learnerId }, updated, affectedConcepts(knIds, state.dependents));
  return [
    evidenceRow(event, evidence, knIds),
    ...historyDeltas(event, evidence, knIds),
    ...upserts,
    ...repairs(event, state, evidence, knIds),
    ...frontier,
  ];
}

export const evidenceProjector: EventProjector = {
  type: "evidence.recorded",
  plan: (event) => ({ knIds: readStrings(event.payload, "knIds"), withDependents: true }),
  apply,
};
