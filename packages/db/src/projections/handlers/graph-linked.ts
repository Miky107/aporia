import { nodeId } from "../ids";
import { readOptionalNumber, readString } from "../payload";
import type { Delta, EventHandler, ProjectionContext } from "../types";

function link(context: ProjectionContext): Delta | null {
  const { event } = context;
  const fromId = readString(event.payload, "fromId");
  const toId = readString(event.payload, "toId");
  const toKnId = readString(event.payload, "toKnId");
  if (fromId === null || (toId === null) === (toKnId === null)) {
    return null;
  }
  return {
    op: "AddEdge",
    id: nodeId(event.id, 0),
    learnerId: event.learnerId,
    edgeKind: readString(event.payload, "kind") ?? "relates",
    fromId,
    toId,
    toKnId,
    weight: readOptionalNumber(event.payload, "weight"),
    polarity: readString(event.payload, "polarity"),
    confidence: readOptionalNumber(event.payload, "confidence"),
    origin: readString(event.payload, "origin") ?? "user",
    sourceEventId: event.id,
    aiInvocationId: readString(event.payload, "aiInvocationId"),
    tValid: event.ts,
  };
}

// Optional retraction: { retract: { target: "node" | "edge", id } } sets t_invalid instead of deleting (bitemporal).
function retraction(context: ProjectionContext): Delta | null {
  const { event } = context;
  const retract = event.payload["retract"];
  if (typeof retract !== "object" || retract === null) {
    return null;
  }
  const { target, id } = retract as Record<string, unknown>;
  if ((target !== "node" && target !== "edge") || typeof id !== "string") {
    return null;
  }
  return { op: "Invalidate", learnerId: event.learnerId, target, id, at: event.ts };
}

export const graphLinkedHandler: EventHandler = {
  type: "graph.linked",
  plan: () => ({ knIds: [], withDependents: false, due: false }),
  apply: (context) => [link(context), retraction(context)].filter((delta): delta is Delta => delta !== null),
};
