import { CURRICULUM_POLICY } from "@aporia/core/generated";
import { type Suggestion, suggestLinks } from "@aporia/graph";
import { EmbeddingUnavailable, type EmbeddingModel } from "../ports/embedding.js";
import type { ConceptLinkStore } from "../ports/concept-links.js";
import type { IdGenerator } from "../ports/runtime.js";
import type { SessionEventStore } from "../ports/session-events.js";
import type { SessionService } from "./session-service.js";

/** Recorded per suggestion; the projector folds it into a suggested link row (ADR-036 decision 2). */
export const LINK_SUGGESTED_EVENT = "link.suggested";

export interface SuggestionPolicy {
  /** At most this many suggestions per concept mention (ADR-036: linkCandidatesK). */
  readonly k: number;
  /** Minimum cosine similarity of a suggestion (ADR-036: linkSuggestThreshold, provisional until L1 evals). */
  readonly threshold: number;
}

export const DEFAULT_SUGGESTION_POLICY: SuggestionPolicy = {
  k: CURRICULUM_POLICY.linkCandidatesK,
  threshold: CURRICULUM_POLICY.linkSuggestThreshold,
};

/** A concept the learner's session mentions: the title is embedded, the id names the node. */
export interface ConceptMention {
  readonly conceptId: string;
  readonly title: string;
}

export interface ConceptSuggestionService {
  /**
   * Embeds the mention's title, finds the closest concepts of the owner that are not yet linked, and records one
   * `link.suggested` event per suggestion into `sessionId`. Without an embedding model it suggests nothing.
   */
  suggest(
    ownerId: string,
    sessionId: string,
    mention: ConceptMention,
  ): Promise<readonly Suggestion[]>;
}

export interface ConceptSuggestionDeps {
  /** Null when no embedding backend is configured: the pipeline then records nothing. */
  readonly embedder: EmbeddingModel | null;
  readonly links: Pick<ConceptLinkStore, "candidateEmbeddings" | "linkedConceptIds">;
  readonly events: Pick<SessionEventStore, "record">;
  readonly sessions: Pick<SessionService, "requireOwned">;
  readonly ids: IdGenerator;
  readonly policy?: SuggestionPolicy | undefined;
}

// A vector the embedder did not produce at its declared size is an error, not a suggestion.
async function embedTitle(embedder: EmbeddingModel, title: string): Promise<readonly number[]> {
  const [vector] = await embedder.embed([title]);
  if (vector === undefined || vector.length !== embedder.dimensions) {
    throw new EmbeddingUnavailable("embedding backend returned a vector of the wrong size");
  }
  return Array.from(vector);
}

async function recordSuggestion(
  deps: ConceptSuggestionDeps,
  sessionId: string,
  conceptId: string,
  found: Suggestion,
): Promise<void> {
  await deps.events.record({
    sessionId,
    type: LINK_SUGGESTED_EVENT,
    payload: {
      linkId: deps.ids.next(),
      nodeAId: conceptId,
      nodeBId: found.conceptId,
      relation: "same_concept",
      score: found.score,
    },
  });
}

export function createConceptSuggestionService(
  deps: ConceptSuggestionDeps,
): ConceptSuggestionService {
  const policy = deps.policy ?? DEFAULT_SUGGESTION_POLICY;
  return {
    suggest: async (ownerId, sessionId, mention) => {
      const session = await deps.sessions.requireOwned(ownerId, sessionId);
      if (deps.embedder === null) return [];
      const vector = await embedTitle(deps.embedder, mention.title);
      const pool = await deps.links.candidateEmbeddings(ownerId, mention.conceptId);
      // A stored vector of another size belongs to another model: it cannot be compared, so it is skipped.
      const comparable = pool.filter((candidate) => candidate.vector.length === vector.length);
      const excluded = new Set(await deps.links.linkedConceptIds(ownerId, mention.conceptId));
      const found = suggestLinks(
        { conceptId: mention.conceptId, threadId: session.threadId, vector },
        comparable,
        { threshold: policy.threshold, k: policy.k, excluded },
      );
      for (const suggestion of found) {
        await recordSuggestion(deps, sessionId, mention.conceptId, suggestion);
      }
      return found;
    },
  };
}
