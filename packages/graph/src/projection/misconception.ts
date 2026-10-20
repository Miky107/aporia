import { nodeId } from "../ids.js";
import type { AddEdge, AddNode, GraphDelta } from "../delta.js";
import { clampConfidence, shouldOpenHold } from "../misconception/detect.js";
import type { Detection } from "../misconception/types.js";
import type { EventProjector, ProjectableEvent, ProjectionState } from "../ports/projection.js";
import { readNumber, readString } from "./payload.js";

function detectionOf(event: ProjectableEvent): Detection | null {
  const misconceptionId = readString(event.payload, "misconceptionId");
  const conceptId = readString(event.payload, "conceptId");
  if (misconceptionId === null || conceptId === null) {
    return null;
  }
  return { misconceptionId, conceptId, confidence: clampConfidence(readNumber(event.payload, "confidence", 0)) };
}

function base(event: ProjectableEvent) {
  return { learnerId: event.learnerId, origin: "aporia", sourceEventId: event.id, aiInvocationId: null, tValid: event.ts };
}

// A `holds` edge must start at a prediction or episode; the detection records the learner's claim as a prediction
// (ordinal 0) anchored to the concept (ordinal 1), then opens the hold on the shared misconception (ordinal 2).
function openHold(event: ProjectableEvent, detection: Detection): GraphDelta[] {
  const claim: AddNode = {
    ...base(event),
    op: "AddNode",
    id: nodeId(event.id, 0),
    threadId: event.threadId,
    nodeKind: "prediction",
    title: (readString(event.payload, "title") ?? "claim").slice(0, 200),
    body: {},
    confidence: detection.confidence,
  };
  const edge = (ordinal: number, edgeKind: string, toKnId: string): AddEdge => ({
    ...base(event),
    op: "AddEdge",
    id: nodeId(event.id, ordinal),
    edgeKind,
    fromId: claim.id,
    toId: null,
    toKnId,
    weight: null,
    polarity: null,
    confidence: detection.confidence,
  });
  return [claim, edge(1, "about", detection.conceptId), edge(2, "holds", detection.misconceptionId)];
}

function apply(event: ProjectableEvent, state: ProjectionState): readonly GraphDelta[] {
  const detection = detectionOf(event);
  return detection !== null && shouldOpenHold(detection, state.openHolds) ? openHold(event, detection) : [];
}

export const misconceptionProjector: EventProjector = {
  type: "misconception.detected",
  plan: (event) => {
    const conceptId = readString(event.payload, "conceptId");
    return { knIds: conceptId === null ? [] : [conceptId], withDependents: false };
  },
  apply,
};
