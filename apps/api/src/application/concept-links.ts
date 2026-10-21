import { type LinkDecision, LinkDecisionError, decideLink } from "@aporia/graph";
import { type Page, pageRequestOf } from "../domain/cursor.js";
import { DomainError, notFound } from "../domain/errors.js";
import type { Clock } from "../ports/runtime.js";
import type {
  ConceptHit,
  ConceptLink,
  ConceptLinkStore,
  LinkStatus,
  TitledConceptLink,
} from "../ports/concept-links.js";
import type { InternalEvent, SessionEventStore } from "../ports/session-events.js";
import type { SessionService } from "./session-service.js";

export const LINK_PAGE_DEFAULT = 50;
export const LINK_PAGE_MAX = 200;
export const CONCEPT_SEARCH_LIMIT = 20;

/** Events a person's decision writes into the link's session. The projector folds them into the link row. */
export const LINK_CONFIRMED_EVENT = "link.confirmed";
export const LINK_REJECTED_EVENT = "link.rejected";

const DECISION_EVENT: Record<LinkDecision, string> = {
  confirmed: LINK_CONFIRMED_EVENT,
  rejected: LINK_REJECTED_EVENT,
};

export interface LinkPageOptions {
  readonly limit?: number | undefined;
  readonly cursor?: string | null | undefined;
  /** Only the links suggested in this thread. Omitted lists the links of every thread. */
  readonly threadId?: string | undefined;
}

export interface ConceptLinkService {
  /** Links of the owner in one status (or every status when null), newest first. */
  list(
    ownerId: string,
    status: LinkStatus | null,
    options?: LinkPageOptions,
  ): Promise<Page<TitledConceptLink>>;
  /** The person confirms a suggested link. Returns the link as decided; `decidedEventId` is set once the projection runs. */
  confirm(ownerId: string, linkId: string): Promise<TitledConceptLink>;
  /** The person rejects a suggested link. Same return shape as `confirm`. */
  reject(ownerId: string, linkId: string): Promise<TitledConceptLink>;
  /** Concepts of the owner whose title contains `query`. A blank query returns no hits and reads nothing. */
  searchConcepts(ownerId: string, query: string): Promise<readonly ConceptHit[]>;
}

/** Only the ports the service reads or writes: the link store (no test seeding), the event log and session ownership. */
export interface ConceptLinkServiceDeps {
  readonly links: ConceptLinkStore;
  readonly events: Pick<SessionEventStore, "record">;
  readonly sessions: Pick<SessionService, "requireOwned">;
  readonly clock: Clock;
}

async function requireLink(
  links: ConceptLinkStore,
  ownerId: string,
  linkId: string,
): Promise<TitledConceptLink> {
  const link = await links.getLink(ownerId, linkId);
  if (link === null) throw notFound("link");
  return link;
}

// A decision is a domain transition: only a suggested link moves, and a person confirms. Anything else is a conflict.
function nextStatus(link: ConceptLink, decision: LinkDecision): LinkDecision {
  try {
    return decideLink(link.status, decision, "person");
  } catch (error) {
    if (error instanceof LinkDecisionError) throw new DomainError("conflict", error.message);
    throw error;
  }
}

// Field names follow the asyncapi conceptLink payload: flat, and `mapping` and `score` are absent (not null) when unset.
function decisionPayload(link: ConceptLink): Record<string, unknown> {
  return {
    linkId: link.id,
    nodeAId: link.nodeAId,
    nodeBId: link.nodeBId,
    relation: link.relation,
    ...(link.mapping === null ? {} : { mapping: link.mapping }),
    ...(link.score === null ? {} : { score: link.score }),
  };
}

export function createConceptLinkService(deps: ConceptLinkServiceDeps): ConceptLinkService {
  const decide = async (
    ownerId: string,
    linkId: string,
    decision: LinkDecision,
  ): Promise<TitledConceptLink> => {
    const link = await requireLink(deps.links, ownerId, linkId);
    await deps.sessions.requireOwned(ownerId, link.sessionId);
    const status = nextStatus(link, decision);
    const event: InternalEvent = {
      sessionId: link.sessionId,
      type: DECISION_EVENT[status],
      payload: decisionPayload(link),
    };
    await deps.events.record(event);
    return { ...link, status, decidedAt: deps.clock.now() };
  };
  return {
    list: async (ownerId, status, options = {}) => {
      const request = pageRequestOf(options, LINK_PAGE_DEFAULT, LINK_PAGE_MAX);
      return deps.links.listLinks(ownerId, status, request, options.threadId);
    },
    confirm: (ownerId, linkId) => decide(ownerId, linkId, "confirmed"),
    reject: (ownerId, linkId) => decide(ownerId, linkId, "rejected"),
    searchConcepts: async (ownerId, query) => {
      const term = query.trim();
      if (term === "") return [];
      return deps.links.searchConcepts(ownerId, term, CONCEPT_SEARCH_LIMIT);
    },
  };
}
