import { describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import type { Session } from "../../domain/session/session.js";
import type { ConceptLink } from "../../ports/concept-links.js";
import { createMemoryConceptLinkStore, type MemoryConceptLinkStore } from "./concept-links.js";
import { createMemoryPersistence } from "./persistence.js";
import { createMemoryTables } from "./tables.js";

const OWNER = "owner-1";
const OTHER = "owner-2";
const RECORDED = new Date("2026-10-20T10:00:00.000Z");

function link(id: string, nodeAId: string, nodeBId: string): ConceptLink {
  return {
    id,
    sessionId: "session-1",
    nodeAId,
    nodeBId,
    relation: "same_concept",
    mapping: null,
    status: "suggested",
    score: 0.91,
    origin: "system",
    suggestedEventId: `event-${id}`,
    decidedEventId: null,
    recordedAt: RECORDED,
    decidedAt: null,
  };
}

function seededPersistence() {
  const persistence = createMemoryPersistence({
    clock: { now: () => RECORDED },
    ids: { next: () => "id-1" },
    logger: silentLogger,
  });
  // The memory backend exposes its test seeding through the same object (see MemoryConceptLinkStore).
  const store = persistence.conceptLinks as MemoryConceptLinkStore;
  for (const owner of [OWNER, OTHER]) {
    store.seedConcept(owner, `${owner}-a`, {
      title: "Limits",
      threadIds: ["thread-1"],
      embedding: [1, 0],
    });
    store.seedConcept(owner, `${owner}-b`, {
      title: "Continuity",
      threadIds: ["thread-1"],
      embedding: [0, 1],
    });
    store.seedLink(owner, link(`${owner}-link`, `${owner}-a`, `${owner}-b`));
  }
  return { persistence, store };
}

describe("memory concept links: erasure", () => {
  it("removes the links and concept nodes of the erased owner only", async () => {
    const { persistence, store } = seededPersistence();

    await persistence.eraseLearner(OWNER);

    const page = await store.listLinks(OWNER, null, { limit: 10, cursor: null });
    expect(page.items).toEqual([]);
    expect(await store.getLink(OWNER, `${OWNER}-link`)).toBeNull();
    expect(await store.searchConcepts(OWNER, "limits", 10)).toEqual([]);
    expect(await store.conceptEmbedding(OWNER, `${OWNER}-a`)).toBeNull();
    expect(await store.linkedConceptIds(OWNER, `${OWNER}-a`)).toEqual([]);

    const survivor = await store.listLinks(OTHER, null, { limit: 10, cursor: null });
    expect(survivor.items.map((item) => item.id)).toEqual([`${OTHER}-link`]);
    expect(await store.searchConcepts(OTHER, "limits", 10)).toHaveLength(1);
  });
});

describe("memory concept links: titles and thread filter", () => {
  function sessionOf(id: string, threadId: string): Session {
    return { id, threadId, ownerId: OWNER, createdAt: RECORDED, endedAt: null };
  }

  it("titles each link from its two concepts, and null for a concept with no node", async () => {
    const store = createMemoryConceptLinkStore(createMemoryTables());
    store.seedConcept(OWNER, "a", {
      title: "Ohm's law",
      threadIds: ["thread-1"],
      embedding: [1, 0],
    });
    store.seedLink(OWNER, link("l1", "a", "missing"));

    expect(await store.getLink(OWNER, "l1")).toMatchObject({
      fromTitle: "Ohm's law",
      toTitle: null,
    });
    const page = await store.listLinks(OWNER, null, { limit: 10, cursor: null });
    expect(page.items[0]).toMatchObject({ fromTitle: "Ohm's law", toTitle: null });
  });

  it("lists only the links suggested in the given thread, and every thread when none is given", async () => {
    const tables = createMemoryTables();
    const store = createMemoryConceptLinkStore(tables);
    tables.sessions.set("session-1", sessionOf("session-1", "thread-1"));
    tables.sessions.set("session-2", sessionOf("session-2", "thread-2"));
    store.seedLink(OWNER, link("in-one", "a", "b"));
    store.seedLink(OWNER, { ...link("in-two", "a", "b"), sessionId: "session-2" });

    const inOne = await store.listLinks(OWNER, null, { limit: 10, cursor: null }, "thread-1");
    expect(inOne.items.map((item) => item.id)).toEqual(["in-one"]);
    const everywhere = await store.listLinks(OWNER, null, { limit: 10, cursor: null });
    expect(everywhere.items).toHaveLength(2);
  });
});

describe("memory concept links: store", () => {
  it("does not expose one owner's link to another owner", async () => {
    const store = createMemoryConceptLinkStore(createMemoryTables());
    store.seedLink(OWNER, link("shared", "a", "b"));

    expect(await store.getLink(OTHER, "shared")).toBeNull();
    expect((await store.listLinks(OTHER, null, { limit: 10, cursor: null })).items).toEqual([]);
  });
});
