import { recomputeFrontier } from "../frontier";
import { applyEvidence, type EvidenceEvent, emptyMastery } from "@aporia/graph";
import { readNumber, readOutcome, readString, readStrings } from "../payload";
import type { Delta, EventHandler, KnId, MasteryRow, ProjectableEvent, ProjectionContext } from "../types";

function evidenceOf(event: ProjectableEvent): EvidenceEvent {
  return {
    kind: readString(event.payload, "kind") ?? "solve",
    outcome: readOutcome(event.payload),
    weight: readNumber(event.payload, "weight", 1),
    confidence: readNumber(event.payload, "confidence", 1),
    helpLevel: Math.min(3, Math.max(0, readNumber(event.payload, "helpLevel", 0))),
    at: event.ts,
  };
}

function evidenceRow(context: ProjectionContext, evidence: EvidenceEvent, knIds: readonly KnId[]): Delta {
  const { event } = context;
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

// Concepts whose frontier row can change: each touched concept and its direct dependents.
function affected(context: ProjectionContext, knIds: readonly KnId[]): KnId[] {
  return [...new Set(knIds.flatMap((knId) => [knId, ...(context.dependents.get(knId) ?? [])]))];
}

function apply(context: ProjectionContext): readonly Delta[] {
  const { event } = context;
  const knIds = [...new Set(readStrings(event.payload, "knIds"))];
  if (knIds.length === 0) {
    return [];
  }
  const evidence = evidenceOf(event);
  const updated = new Map<KnId, MasteryRow>(context.mastery);
  const upserts: Delta[] = knIds.map((knId) => {
    const row = applyEvidence(context.mastery.get(knId) ?? emptyMastery(knId), evidence);
    updated.set(knId, row);
    return { op: "UpsertMastery", learnerId: event.learnerId, eventId: event.id, at: event.ts, row };
  });
  return [evidenceRow(context, evidence, knIds), ...upserts, ...recomputeFrontier(context, updated, affected(context, knIds))];
}

export const evidenceHandler: EventHandler = {
  type: "evidence.recorded",
  plan: (event) => ({ knIds: readStrings(event.payload, "knIds"), withDependents: true, due: false }),
  apply,
};
