import type { Page, PageRequest } from "../domain/cursor.js";

export type LinkStatus = "suggested" | "confirmed" | "rejected";
export type LinkRelation = "same_concept" | "prerequisite" | "analogy" | "contrasts_with";
export type LinkOrigin = "system" | "joint";

/**
 * A link between two concepts of one learner, as the projector stores it (ADR-036 decision 2). `sessionId` is the
 * session of the suggesting event: decisions are recorded into that same session.
 */
export interface ConceptLink {
  readonly id: string;
  readonly sessionId: string;
  readonly nodeAId: string;
  readonly nodeBId: string;
  readonly relation: LinkRelation;
  readonly mapping: string | null;
  readonly status: LinkStatus;
  /** Cosine similarity; null when a person proposed the link in conversation. */
  readonly score: number | null;
  readonly origin: LinkOrigin;
  readonly suggestedEventId: string;
  readonly decidedEventId: string | null;
  readonly recordedAt: Date;
  readonly decidedAt: Date | null;
}

/** A link as the reads return it: with the titles of its two concepts. A title is null when the concept has no node. */
export interface TitledConceptLink extends ConceptLink {
  /** Title of the concept `nodeAId`. */
  readonly fromTitle: string | null;
  /** Title of the concept `nodeBId`. */
  readonly toTitle: string | null;
}

/** A concept matched by a title search. */
export interface ConceptHit {
  readonly conceptId: string;
  readonly title: string;
}

/** A concept's embedding and the threads that mention it: the input of `suggestLinks`. Plaintext in process only. */
export interface ConceptEmbedding {
  readonly conceptId: string;
  readonly threadIds: readonly string[];
  readonly vector: readonly number[];
}

/**
 * Concept links and the reads the suggestion step needs. Every call is scoped to one owner (the learner): a row of
 * another learner is never returned. Link rows are written only by the projector that folds the link events.
 */
export interface ConceptLinkStore {
  /**
   * Links of the owner, newest first. A null `status` lists every status. A `threadId` keeps the links suggested in
   * that thread (the thread of the suggesting event).
   */
  listLinks(
    ownerId: string,
    status: LinkStatus | null,
    request: PageRequest,
    threadId?: string,
  ): Promise<Page<TitledConceptLink>>;
  /** One link of the owner, or null when it does not exist or belongs to someone else. */
  getLink(ownerId: string, linkId: string): Promise<TitledConceptLink | null>;
  /** Concepts of the owner whose title contains `query` (case-insensitive), by title, at most `limit`. */
  searchConcepts(ownerId: string, query: string, limit: number): Promise<readonly ConceptHit[]>;
  /** The embedding of one concept of the owner, or null when it has none yet. */
  conceptEmbedding(ownerId: string, conceptId: string): Promise<ConceptEmbedding | null>;
  /** The embeddings of every other concept of the owner that has one: the candidate pool for `suggestLinks`. */
  candidateEmbeddings(ownerId: string, conceptId: string): Promise<readonly ConceptEmbedding[]>;
  /** Partner ids of every link of `conceptId` in any status. Suggestions must not repeat them (rejected pairs included). */
  linkedConceptIds(ownerId: string, conceptId: string): Promise<readonly string[]>;
}
