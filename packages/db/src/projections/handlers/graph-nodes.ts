import { nodeId } from "../ids";
import { readObject, readOptionalNumber, readString, readStrings } from "../payload";
import type { AddEdge, AddNode, Delta, EventHandler, LoadPlan, ProjectableEvent, ProjectionContext } from "../types";

const NO_PRELOAD: LoadPlan = { knIds: [], withDependents: false, due: false };

function node(event: ProjectableEvent, ordinal: number, nodeKind: string): AddNode {
  return {
    op: "AddNode",
    id: nodeId(event.id, ordinal),
    learnerId: event.learnerId,
    threadId: event.threadId,
    nodeKind,
    title: (readString(event.payload, "title") ?? nodeKind).slice(0, 200),
    body: readObject(event.payload, "body"),
    origin: readString(event.payload, "origin") ?? "inferred",
    confidence: readOptionalNumber(event.payload, "confidence"),
    sourceEventId: event.id,
    aiInvocationId: readString(event.payload, "aiInvocationId"),
    tValid: event.ts,
  };
}

function aboutEdge(event: ProjectableEvent, ordinal: number, fromId: string, knId: string): AddEdge {
  return {
    op: "AddEdge",
    id: nodeId(event.id, ordinal),
    learnerId: event.learnerId,
    edgeKind: "about",
    fromId,
    toId: null,
    toKnId: knId,
    weight: null,
    polarity: null,
    confidence: readOptionalNumber(event.payload, "confidence"),
    origin: readString(event.payload, "origin") ?? "inferred",
    sourceEventId: event.id,
    aiInvocationId: readString(event.payload, "aiInvocationId"),
    tValid: event.ts,
  };
}

function knIdsOf(event: ProjectableEvent): string[] {
  const single = readString(event.payload, "knId");
  return single === null ? readStrings(event.payload, "knIds") : [single];
}

// A node plus one "about" edge per referenced concept. Ordinal 0 is the node, 1..n the edges.
function nodeWithAboutEdges(nodeKind: string, context: ProjectionContext): readonly Delta[] {
  const { event } = context;
  const created = node(event, 0, nodeKind);
  const edges = knIdsOf(event).map((knId, index) => aboutEdge(event, index + 1, created.id, knId));
  return [created, ...edges];
}

function handler(type: string, nodeKind: string): EventHandler {
  return { type, plan: () => NO_PRELOAD, apply: (context) => nodeWithAboutEdges(nodeKind, context) };
}

export const interpretationHandler = handler("interpretation.made", "interpretation");
export const misconceptionHandler = handler("misconception.detected", "misconception");

// moment.created records the moment as a history node so later edges can point at it.
export const momentCreatedHandler: EventHandler = {
  type: "moment.created",
  plan: () => NO_PRELOAD,
  apply: (context) => [node(context.event, 0, "moment")],
};
