import { describe, expect, it } from "vitest";
import { notFound } from "../domain/errors.js";
import type { Session } from "../domain/session/session.js";
import type {
  ConceptHit,
  ConceptLink,
  ConceptLinkStore,
  LinkStatus,
  TitledConceptLink,
} from "../ports/concept-links.js";
import type { InternalEvent } from "../ports/session-events.js";
import { createConceptLinkService, LINK_PAGE_DEFAULT } from "./concept-links.js";
import type { SessionService } from "./session-service.js";

const OWNER = "learner-1";
const NOW = new Date("2026-10-20T15:00:00Z");
const CONCEPTS: readonly ConceptHit[] = [
  { conceptId: "c-a", title: "Ohm's law" },
  { conceptId: "c-b", title: "Resistance" },
];

interface Row {
  readonly ownerId: string;
  readonly link: ConceptLink;
}

interface Setup {
  readonly rows?: readonly Row[];
  readonly owned?: readonly string[];
}

interface ListCall {
  readonly ownerId: string;
  readonly status: LinkStatus | null;
  readonly limit: number;
  readonly cursor: string | null;
  readonly threadId: string | undefined;
}

function linkOf(overrides: Partial<ConceptLink> = {}): ConceptLink {
  return {
    id: "link-1",
    sessionId: "session-1",
    nodeAId: "c-a",
    nodeBId: "c-b",
    relation: "same_concept",
    mapping: null,
    status: "suggested",
    score: 0.91,
    origin: "system",
    suggestedEventId: "event-1",
    decidedEventId: null,
    recordedAt: NOW,
    decidedAt: null,
    ...overrides,
  };
}

function sessionOf(id: string): Session {
  return { id, threadId: "thread-1", ownerId: OWNER, createdAt: NOW, endedAt: null };
}

function titleOfConcept(conceptId: string): string | null {
  return CONCEPTS.find((concept) => concept.conceptId === conceptId)?.title ?? null;
}

/** The store reads a link with the titles of its two concepts. */
function titledOf(link: ConceptLink): TitledConceptLink {
  return {
    ...link,
    fromTitle: titleOfConcept(link.nodeAId),
    toTitle: titleOfConcept(link.nodeBId),
  };
}

// The fake store answers reads only: it never projects events, so decisions are checked through the recorded events.
function fakeLinks(rows: readonly Row[]) {
  const listCalls: ListCall[] = [];
  const searchCalls: string[] = [];
  const store: ConceptLinkStore = {
    listLinks: (ownerId, status, request, threadId) => {
      listCalls.push({ ownerId, status, limit: request.limit, cursor: request.cursor, threadId });
      const items = rows
        .filter((row) => row.ownerId === ownerId && (status === null || row.link.status === status))
        .map((row) => titledOf(row.link));
      return Promise.resolve({ items, nextCursor: null });
    },
    getLink: (ownerId, linkId) => {
      const link = rows.find((row) => row.ownerId === ownerId && row.link.id === linkId)?.link;
      return Promise.resolve(link === undefined ? null : titledOf(link));
    },
    searchConcepts: (ownerId, query, limit) => {
      searchCalls.push(query);
      const matches =
        ownerId === OWNER
          ? CONCEPTS.filter((concept) => concept.title.toLowerCase().includes(query.toLowerCase()))
          : [];
      return Promise.resolve(matches.slice(0, limit));
    },
    conceptEmbedding: () => Promise.resolve(null),
    candidateEmbeddings: () => Promise.resolve([]),
    linkedConceptIds: () => Promise.resolve([]),
  };
  return { store, listCalls, searchCalls };
}

function fakeEvents() {
  const recorded: InternalEvent[] = [];
  return {
    recorded,
    record: (event: InternalEvent) => {
      recorded.push(event);
      return Promise.resolve();
    },
  };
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

function setup({ rows = [{ ownerId: OWNER, link: linkOf() }], owned = ["session-1"] }: Setup = {}) {
  const links = fakeLinks(rows);
  const events = fakeEvents();
  const service = createConceptLinkService({
    links: links.store,
    events,
    sessions: fakeSessions(owned),
    clock: { now: () => NOW },
  });
  return { service, links, events };
}

describe("listing links", () => {
  it("reads one status with the default page size", async () => {
    const { service, links } = setup({
      rows: [
        { ownerId: OWNER, link: linkOf() },
        { ownerId: OWNER, link: linkOf({ id: "link-2", status: "confirmed" }) },
      ],
    });
    const page = await service.list(OWNER, "suggested");
    expect(page.items.map((link) => link.id)).toEqual(["link-1"]);
    expect(links.listCalls).toEqual([
      { ownerId: OWNER, status: "suggested", limit: LINK_PAGE_DEFAULT, cursor: null },
    ]);
  });

  it("titles each link from its two concepts and passes the thread filter to the store", async () => {
    const { service, links } = setup();
    const page = await service.list(OWNER, null, { threadId: "thread-1" });
    expect(links.listCalls[0]?.threadId).toBe("thread-1");
    expect(page.items[0]).toMatchObject({ fromTitle: "Ohm's law", toTitle: "Resistance" });
  });

  it("refuses a page size above the maximum before it reads", async () => {
    const { service, links } = setup();
    await expect(service.list(OWNER, null, { limit: 500 })).rejects.toMatchObject({
      kind: "invalid",
    });
    expect(links.listCalls).toHaveLength(0);
  });

  it("shows another learner no links", async () => {
    const { service } = setup();
    expect((await service.list("learner-2", null)).items).toEqual([]);
  });
});

describe("confirming a link", () => {
  it("records link.confirmed into the link's session and returns the link confirmed", async () => {
    const { service, events } = setup();
    const decided = await service.confirm(OWNER, "link-1");
    expect(decided).toMatchObject({ id: "link-1", status: "confirmed", decidedAt: NOW });
    expect(events.recorded).toEqual([
      {
        sessionId: "session-1",
        type: "link.confirmed",
        payload: {
          linkId: "link-1",
          nodeAId: "c-a",
          nodeBId: "c-b",
          relation: "same_concept",
          score: 0.91,
        },
      },
    ]);
  });

  it("omits the score of a joint link that has none", async () => {
    const { service, events } = setup({
      rows: [{ ownerId: OWNER, link: linkOf({ score: null, origin: "joint" }) }],
    });
    await service.confirm(OWNER, "link-1");
    expect(events.recorded[0]?.payload).not.toHaveProperty("score");
    expect(events.recorded[0]?.payload).not.toHaveProperty("mapping");
  });

  it("treats a missing link and another learner's link alike: not found, nothing recorded", async () => {
    const { service, events } = setup();
    await expect(service.confirm(OWNER, "link-missing")).rejects.toMatchObject({
      kind: "not_found",
    });
    await expect(service.confirm("learner-2", "link-1")).rejects.toMatchObject({
      kind: "not_found",
    });
    expect(events.recorded).toHaveLength(0);
  });

  it("conflicts on a link that already has a decision, and records nothing", async () => {
    const { service, events } = setup({
      rows: [{ ownerId: OWNER, link: linkOf({ status: "rejected" }) }],
    });
    await expect(service.confirm(OWNER, "link-1")).rejects.toMatchObject({ kind: "conflict" });
    await expect(service.reject(OWNER, "link-1")).rejects.toMatchObject({ kind: "conflict" });
    expect(events.recorded).toHaveLength(0);
  });

  it("is not found when the link's session is not the learner's, and records nothing", async () => {
    const { service, events } = setup({ owned: [] });
    await expect(service.confirm(OWNER, "link-1")).rejects.toMatchObject({ kind: "not_found" });
    expect(events.recorded).toHaveLength(0);
  });
});

describe("rejecting a link", () => {
  it("records link.rejected and returns the link rejected", async () => {
    const { service, events } = setup();
    const decided = await service.reject(OWNER, "link-1");
    expect(decided).toMatchObject({ status: "rejected", decidedAt: NOW });
    expect(events.recorded.map((event) => event.type)).toEqual(["link.rejected"]);
  });

  it("keeps the mapping of an analogy in the payload", async () => {
    const mapping = "resistance plays the role of friction";
    const { service, events } = setup({
      rows: [
        {
          ownerId: OWNER,
          link: linkOf({ relation: "analogy", mapping, score: null, origin: "joint" }),
        },
      ],
    });
    await service.reject(OWNER, "link-1");
    expect(events.recorded[0]?.payload).toMatchObject({ relation: "analogy", mapping });
  });
});

describe("searching concepts", () => {
  it("matches titles case-insensitively after trimming the query", async () => {
    const { service, links } = setup();
    expect(await service.searchConcepts(OWNER, "  OHM ")).toEqual([
      { conceptId: "c-a", title: "Ohm's law" },
    ]);
    expect(links.searchCalls).toEqual(["OHM"]);
  });

  it("returns a learner's concepts and never another learner's", async () => {
    const { service } = setup();
    expect(await service.searchConcepts("learner-2", "ohm")).toEqual([]);
  });

  it("a blank query returns nothing and reads nothing", async () => {
    const { service, links } = setup();
    expect(await service.searchConcepts(OWNER, "   ")).toEqual([]);
    expect(links.searchCalls).toHaveLength(0);
  });
});
