import {
  LINK_RELATIONS,
  linkViolations,
  orderedPair,
  type LinkDecision,
  type LinkRelation,
} from "@aporia/graph";
import { readOptionalNumber, readString } from "../payload";
import type { AddLink, DecideLink, Delta, EventHandler, ProjectionContext } from "../types";

const NO_PRELOAD = { knIds: [], withDependents: false, due: false } as const;

// The link, node and pair columns are uuid: a payload that is not a uuid is dropped instead of failing the batch.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Payload = Readonly<Record<string, unknown>>;

interface LinkIdentity {
  readonly linkId: string;
  readonly relation: LinkRelation;
  readonly nodeAId: string;
  readonly nodeBId: string;
}

interface LinkPayload extends LinkIdentity {
  readonly mapping: string | null;
  readonly score: number | null;
}

function uuidOf(payload: Payload, key: string): string | null {
  const value = readString(payload, key);
  return value !== null && UUID.test(value) ? value : null;
}

function relationOf(payload: Payload): LinkRelation | null {
  const value = readString(payload, "relation");
  return LINK_RELATIONS.find((relation) => relation === value) ?? null;
}

// Symmetric relations come out with the smaller node id first, so each pair has one canonical row.
function identityOf(payload: Payload): LinkIdentity | null {
  const linkId = uuidOf(payload, "linkId");
  const relation = relationOf(payload);
  const nodeA = uuidOf(payload, "nodeAId");
  const nodeB = uuidOf(payload, "nodeBId");
  if (linkId === null || relation === null || nodeA === null || nodeB === null) return null;
  const pair = orderedPair(relation, nodeA, nodeB);
  return { linkId, relation, nodeAId: pair.nodeA, nodeBId: pair.nodeB };
}

// Structural rules only (self link, analogy without mapping, score range); whether a link is right is the person's call.
function linkOf(payload: Payload): LinkPayload | null {
  const identity = identityOf(payload);
  if (identity === null) return null;
  const mapping = readString(payload, "mapping");
  const score = readOptionalNumber(payload, "score");
  if (score !== null && Math.abs(score) > 1) return null;
  const draft = {
    relation: identity.relation,
    nodeA: identity.nodeAId,
    nodeB: identity.nodeBId,
    mapping,
  };
  if (linkViolations(draft).length > 0) return null;
  return { ...identity, mapping, score };
}

function suggestion(context: ProjectionContext): readonly Delta[] {
  const link = linkOf(context.event.payload);
  if (link === null) return [];
  const { event } = context;
  const delta: AddLink = {
    op: "AddLink",
    id: link.linkId,
    learnerId: event.learnerId,
    relation: link.relation,
    nodeAId: link.nodeAId,
    nodeBId: link.nodeBId,
    mapping: link.mapping,
    score: link.score,
    // A suggestion carries its similarity; a link without one was proposed by the person (origin 'joint').
    origin: link.score === null ? "joint" : "system",
    suggestedEventId: event.id,
    recordedAt: event.ts,
  };
  return [delta];
}

function decisionOf(status: LinkDecision): (context: ProjectionContext) => readonly Delta[] {
  return (context) => {
    const linkId = uuidOf(context.event.payload, "linkId");
    if (linkId === null) return [];
    const { event } = context;
    const delta: DecideLink = {
      op: "DecideLink",
      learnerId: event.learnerId,
      linkId,
      status,
      eventId: event.id,
      at: event.ts,
    };
    return [delta];
  };
}

export const linkSuggestedHandler: EventHandler = {
  type: "link.suggested",
  plan: () => NO_PRELOAD,
  apply: suggestion,
};

export const linkConfirmedHandler: EventHandler = {
  type: "link.confirmed",
  plan: () => NO_PRELOAD,
  apply: decisionOf("confirmed"),
};

export const linkRejectedHandler: EventHandler = {
  type: "link.rejected",
  plan: () => NO_PRELOAD,
  apply: decisionOf("rejected"),
};
