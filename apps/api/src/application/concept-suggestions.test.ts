import { describe, expect, it } from "vitest";
import { notFound } from "../domain/errors.js";
import type { Session } from "../domain/session/session.js";
import type { ConceptEmbedding } from "../ports/concept-links.js";
import { type EmbeddingModel, EmbeddingUnavailable } from "../ports/embedding.js";
import type { InternalEvent } from "../ports/session-events.js";
import {
  createConceptSuggestionService,
  DEFAULT_SUGGESTION_POLICY,
  type SuggestionPolicy,
} from "./concept-suggestions.js";
import type { SessionService } from "./session-service.js";

const OWNER = "learner-1";
const NOW = new Date("2026-10-20T15:00:00Z");
const MENTION = { conceptId: "c-query", title: "Ohm's law" };

interface Setup {
  readonly embedder?: EmbeddingModel | null;
  readonly pool?: readonly ConceptEmbedding[];
  readonly linked?: readonly string[];
  readonly owned?: readonly string[];
  readonly policy?: SuggestionPolicy;
}

function fakeEmbedder(vector: readonly number[], dimensions = 3): EmbeddingModel {
  return {
    model: "fake-embed",
    dimensions,
    embed: (inputs) => Promise.resolve(inputs.map(() => Float32Array.from(vector))),
  };
}

function concept(
  conceptId: string,
  threadIds: readonly string[],
  vector: readonly number[],
): ConceptEmbedding {
  return { conceptId, threadIds, vector };
}

function sessionOf(id: string): Session {
  return { id, threadId: "thread-1", ownerId: OWNER, createdAt: NOW, endedAt: null };
}

function fakeSessions(owned: readonly string[]): Pick<SessionService, "requireOwned"> {
  return {
    requireOwned: (ownerId, sessionId) => {
      if (ownerId !== OWNER || !owned.includes(sessionId))
        return Promise.reject(notFound("session"));
      return Promise.resolve(sessionOf(sessionId));
    },
  };
}

function setup({
  embedder = fakeEmbedder([1, 0, 0]),
  pool = [],
  linked = [],
  owned = ["session-1"],
  policy,
}: Setup = {}) {
  const reads: string[] = [];
  const recorded: InternalEvent[] = [];
  let next = 0;
  const service = createConceptSuggestionService({
    embedder,
    links: {
      candidateEmbeddings: () => {
        reads.push("candidates");
        return Promise.resolve(pool);
      },
      linkedConceptIds: () => {
        reads.push("linked");
        return Promise.resolve(linked);
      },
    },
    events: {
      record: (event) => {
        recorded.push(event);
        return Promise.resolve();
      },
    },
    sessions: fakeSessions(owned),
    ids: { next: () => `link-${String(++next)}` },
    policy,
  });
  return { service, reads, recorded };
}

describe("suggesting links for a mention", () => {
  it("records one link.suggested per close, unlinked concept of another thread", async () => {
    const { service, recorded } = setup({
      pool: [
        concept("c-near", ["thread-2"], [0.9, 0.1, 0]),
        concept("c-far", ["thread-2"], [0.5, 0.5, 0.7]),
      ],
    });
    const found = await service.suggest(OWNER, "session-1", MENTION);
    expect(found.map((suggestion) => suggestion.conceptId)).toEqual(["c-near"]);
    expect(recorded).toEqual([
      {
        sessionId: "session-1",
        type: "link.suggested",
        payload: {
          linkId: "link-1",
          nodeAId: "c-query",
          nodeBId: "c-near",
          relation: "same_concept",
          score: found[0]?.score,
        },
      },
    ]);
  });

  it("never suggests the concept itself, a linked partner, a concept only in this thread, or a concept of another size", async () => {
    const { service, recorded } = setup({
      pool: [
        concept("c-query", ["thread-2"], [1, 0, 0]),
        concept("c-linked", ["thread-2"], [1, 0, 0]),
        concept("c-same-thread", ["thread-1"], [1, 0, 0]),
        concept("c-size", ["thread-2"], [1, 0]),
      ],
      linked: ["c-linked"],
    });
    expect(await service.suggest(OWNER, "session-1", MENTION)).toEqual([]);
    expect(recorded).toHaveLength(0);
  });
});

describe("suggesting links for a mention: ranking and policy", () => {
  it("suggests at most the policy's k, best first", async () => {
    const pool = Array.from({ length: 7 }, (_, i) =>
      concept(`c-${String(i)}`, ["thread-2"], [1, i * 0.01, 0]),
    );
    const { service, recorded } = setup({ pool });
    const found = await service.suggest(OWNER, "session-1", MENTION);
    expect(found.map((suggestion) => suggestion.conceptId)).toEqual([
      "c-0",
      "c-1",
      "c-2",
      "c-3",
      "c-4",
    ]);
    expect(recorded).toHaveLength(DEFAULT_SUGGESTION_POLICY.k);
  });

  it("uses the threshold and k it is given", async () => {
    const pool = [
      concept("c-near", ["thread-2"], [0.9, 0.1, 0]),
      concept("c-nearer", ["thread-2"], [0.99, 0.01, 0]),
    ];
    const { service, recorded } = setup({ pool, policy: { k: 1, threshold: 0.8 } });
    expect(await service.suggest(OWNER, "session-1", MENTION)).toHaveLength(1);
    expect(recorded).toHaveLength(1);
  });
});

describe("the suggestion pipeline's guards", () => {
  it("without an embedding model it suggests nothing and reads no candidates", async () => {
    const { service, reads, recorded } = setup({
      embedder: null,
      pool: [concept("c-near", ["thread-2"], [1, 0, 0])],
    });
    expect(await service.suggest(OWNER, "session-1", MENTION)).toEqual([]);
    expect(reads).toEqual([]);
    expect(recorded).toHaveLength(0);
  });

  it("is not found for a session the learner does not own, and records nothing", async () => {
    const { service, recorded } = setup({
      owned: [],
      pool: [concept("c-near", ["thread-2"], [1, 0, 0])],
    });
    await expect(service.suggest(OWNER, "session-1", MENTION)).rejects.toMatchObject({
      kind: "not_found",
    });
    expect(recorded).toHaveLength(0);
  });

  it("refuses a vector of the wrong size from the embedder, and records nothing", async () => {
    const { service, recorded } = setup({
      embedder: fakeEmbedder([1, 0], 3),
      pool: [concept("c-near", ["thread-2"], [1, 0, 0])],
    });
    await expect(service.suggest(OWNER, "session-1", MENTION)).rejects.toBeInstanceOf(
      EmbeddingUnavailable,
    );
    expect(recorded).toHaveLength(0);
  });
});
