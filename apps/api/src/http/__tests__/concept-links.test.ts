// Concept link routes over the composed app (ADR-036): list isolation, concept search, the confirm and reject transitions,
// and the IDOR guard. The memory backend does not project link events yet, so links are seeded as the projector would write
// them. A decision's response and its rules are tested here; the persisted transition is tested by the db projection tests.
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { systemClock } from "../../adapters/system/clock.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import type { MemoryConceptLinkStore } from "../../infrastructure/memory/concept-links.js";
import { createMemoryPersistence } from "../../infrastructure/memory/persistence.js";
import type { ConceptLink, LinkStatus } from "../../ports/concept-links.js";
import type { Persistence } from "../../ports/persistence.js";
import { createTestApp, TEST_WEB_ORIGIN, type TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson, type JsonResult } from "../../test-support/http.js";
import { seedOwnedThread } from "../../test-support/idor-fixtures.js";
import { OWNER_LEARNER, tokenFor } from "../../test-support/tokens.js";

const FOREIGN_LEARNER = "learner-2";
const LINK_FIELDS = [
  "decidedAt",
  "fromTitle",
  "id",
  "mapping",
  "nodeAId",
  "nodeBId",
  "origin",
  "recordedAt",
  "relation",
  "score",
  "sessionId",
  "status",
  "toTitle",
];

const roots: TestApp[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((testApp) => testApp.root.shutdown()));
});

interface World {
  readonly app: TestApp["app"];
  readonly root: TestApp["root"];
  readonly persistence: Persistence;
  readonly links: MemoryConceptLinkStore;
}

/** A composed app on fresh memory persistence, shared with the test so it can seed links directly. */
function freshWorld(): World {
  const persistence = createMemoryPersistence({
    clock: systemClock,
    ids: uuidGenerator,
    logger: silentLogger,
  });
  const testApp = createTestApp({ persistence });
  roots.push(testApp);
  return {
    app: testApp.app,
    root: testApp.root,
    persistence,
    links: persistence.conceptLinks as MemoryConceptLinkStore,
  };
}

async function userIdOf(world: World, learner: string): Promise<string> {
  const principal = await world.root.auth.resolvePrincipal(await tokenFor(world.app, learner));
  if (principal === undefined)
    throw new Error(`the token of ${learner} did not resolve to a principal`);
  return principal.userId;
}

interface SeededLink {
  readonly linkId: string;
  readonly nodeA: string;
  readonly nodeB: string;
  readonly threadId: string;
}

/**
 * A link of `learner`, in one of the learner's own sessions, between two of the learner's concepts. The concepts are titled
 * "Limits" and "Continuity" for every learner, so a search can only be isolated by owner.
 */
async function seedLink(
  world: World,
  learner: string,
  status: LinkStatus = "suggested",
): Promise<SeededLink> {
  const ownerId = await userIdOf(world, learner);
  const thread = await seedOwnedThread(world.app, learner);
  const nodeA = randomUUID();
  const nodeB = randomUUID();
  world.links.seedConcept(ownerId, nodeA, {
    title: "Limits",
    threadIds: [thread.threadId],
    embedding: [1, 0],
  });
  world.links.seedConcept(ownerId, nodeB, {
    title: "Continuity",
    threadIds: [thread.threadId],
    embedding: [0, 1],
  });
  const decided = status !== "suggested";
  const link: ConceptLink = {
    id: randomUUID(),
    sessionId: thread.sessionId,
    nodeAId: nodeA,
    nodeBId: nodeB,
    relation: "same_concept",
    mapping: null,
    status,
    score: 0.91,
    origin: "system",
    suggestedEventId: randomUUID(),
    decidedEventId: decided ? randomUUID() : null,
    recordedAt: new Date(),
    decidedAt: decided ? new Date() : null,
  };
  world.links.seedLink(ownerId, link);
  return { linkId: link.id, nodeA, nodeB, threadId: thread.threadId };
}

function call(
  world: World,
  learner: string,
  method: "GET" | "POST",
  path: string,
): Promise<JsonResult> {
  return sendJson(world.app, { method, path: `/v1${path}`, as: learner });
}

/** The ids of the items in a list response body. */
function itemIds(result: JsonResult): string[] {
  const items = bodyOf(result).items as { id?: string; conceptId?: string }[];
  return items.map((item) => item.id ?? item.conceptId ?? "");
}

describe("GET /v1/links", () => {
  it("lists only the signed-in learner's links, with the contract's fields only", async () => {
    const world = freshWorld();
    const mine = await seedLink(world, OWNER_LEARNER);
    await seedLink(world, FOREIGN_LEARNER);

    const res = await call(world, OWNER_LEARNER, "GET", "/links");

    expect(res.status).toBe(200);
    expect(itemIds(res)).toEqual([mine.linkId]);
    const [item] = bodyOf(res).items as Record<string, unknown>[];
    expect(Object.keys(item ?? {}).sort()).toEqual(LINK_FIELDS);
  });

  it("filters by status and refuses an unknown status", async () => {
    const world = freshWorld();
    await seedLink(world, OWNER_LEARNER, "suggested");
    const confirmed = await seedLink(world, OWNER_LEARNER, "confirmed");

    expect(itemIds(await call(world, OWNER_LEARNER, "GET", "/links?status=confirmed"))).toEqual([
      confirmed.linkId,
    ]);
    expect((await call(world, OWNER_LEARNER, "GET", "/links?status=bogus")).status).toBe(400);
  });

  it("answers 401 to an anonymous caller", async () => {
    const world = freshWorld();
    const res = await sendJson(world.app, { method: "GET", path: "/v1/links", anonymous: true });
    expect(res.status).toBe(401);
  });
});

describe("GET /v1/links titles and thread filter", () => {
  it("titles each link from its two concepts", async () => {
    const world = freshWorld();
    const mine = await seedLink(world, OWNER_LEARNER);

    const [item] = bodyOf(await call(world, OWNER_LEARNER, "GET", "/links")).items as Record<
      string,
      unknown
    >[];

    expect(item).toMatchObject({ id: mine.linkId, fromTitle: "Limits", toTitle: "Continuity" });
  });

  it("filters the links to one thread with ?threadId=", async () => {
    const world = freshWorld();
    const first = await seedLink(world, OWNER_LEARNER);
    const second = await seedLink(world, OWNER_LEARNER);

    expect(
      itemIds(await call(world, OWNER_LEARNER, "GET", `/links?threadId=${first.threadId}`)),
    ).toEqual([first.linkId]);
    expect(
      itemIds(await call(world, OWNER_LEARNER, "GET", `/links?threadId=${second.threadId}`)),
    ).toEqual([second.linkId]);
  });

  it("answers an empty page for another learner's thread and 400 for a malformed threadId", async () => {
    const world = freshWorld();
    const mine = await seedLink(world, OWNER_LEARNER);

    expect(
      itemIds(await call(world, FOREIGN_LEARNER, "GET", `/links?threadId=${mine.threadId}`)),
    ).toEqual([]);
    expect((await call(world, OWNER_LEARNER, "GET", "/links?threadId=not-a-uuid")).status).toBe(
      400,
    );
  });
});

describe("GET /v1/concepts", () => {
  it("searches only the signed-in learner's concepts", async () => {
    const world = freshWorld();
    const mine = await seedLink(world, OWNER_LEARNER);
    await seedLink(world, FOREIGN_LEARNER);

    const res = await call(world, OWNER_LEARNER, "GET", "/concepts?q=limits");

    expect(res.status).toBe(200);
    expect(itemIds(res)).toEqual([mine.nodeA]);
    expect(bodyOf(res).items).toEqual([{ conceptId: mine.nodeA, title: "Limits" }]);
  });

  it("refuses a request without a query", async () => {
    const world = freshWorld();
    expect((await call(world, OWNER_LEARNER, "GET", "/concepts")).status).toBe(400);
  });
});

describe("POST /v1/links/{linkId}/confirm and reject", () => {
  it("confirms a suggested link and returns it as confirmed", async () => {
    const world = freshWorld();
    const link = await seedLink(world, OWNER_LEARNER);

    const res = await call(world, OWNER_LEARNER, "POST", `/links/${link.linkId}/confirm`);

    expect(res.status).toBe(200);
    expect(bodyOf(res)).toMatchObject({ id: link.linkId, status: "confirmed" });
    expect(typeof bodyOf(res).decidedAt).toBe("string");
  });

  it("rejects a suggested link and returns it as rejected", async () => {
    const world = freshWorld();
    const link = await seedLink(world, OWNER_LEARNER);

    const res = await call(world, OWNER_LEARNER, "POST", `/links/${link.linkId}/reject`);

    expect(res.status).toBe(200);
    expect(bodyOf(res)).toMatchObject({ id: link.linkId, status: "rejected" });
  });

  it("answers 409 for a link that is already decided, whichever decision comes second", async () => {
    const world = freshWorld();
    const confirmed = await seedLink(world, OWNER_LEARNER, "confirmed");
    const rejected = await seedLink(world, OWNER_LEARNER, "rejected");

    expect(
      (await call(world, OWNER_LEARNER, "POST", `/links/${confirmed.linkId}/confirm`)).status,
    ).toBe(409);
    expect(
      (await call(world, OWNER_LEARNER, "POST", `/links/${confirmed.linkId}/reject`)).status,
    ).toBe(409);
    expect(
      (await call(world, OWNER_LEARNER, "POST", `/links/${rejected.linkId}/confirm`)).status,
    ).toBe(409);
  });
});

describe("POST /v1/links/{linkId} ownership and anonymous access", () => {
  it("answers 404 for another learner's link and leaves it as it was", async () => {
    const world = freshWorld();
    const mine = await seedLink(world, OWNER_LEARNER);
    const foreign = await seedLink(world, FOREIGN_LEARNER);

    expect(
      (await call(world, FOREIGN_LEARNER, "POST", `/links/${mine.linkId}/confirm`)).status,
    ).toBe(404);
    expect(
      (await call(world, FOREIGN_LEARNER, "POST", `/links/${mine.linkId}/reject`)).status,
    ).toBe(404);
    expect(
      (await call(world, OWNER_LEARNER, "POST", `/links/${foreign.linkId}/confirm`)).status,
    ).toBe(404);
    expect(itemIds(await call(world, OWNER_LEARNER, "GET", "/links?status=suggested"))).toEqual([
      mine.linkId,
    ]);
  });

  it("answers 404 for a missing link and for a malformed link id", async () => {
    const world = freshWorld();
    expect(
      (await call(world, OWNER_LEARNER, "POST", `/links/${randomUUID()}/confirm`)).status,
    ).toBe(404);
    expect((await call(world, OWNER_LEARNER, "POST", "/links/not-a-uuid/reject")).status).toBe(404);
  });

  it("answers 401 to an anonymous decision", async () => {
    const world = freshWorld();
    const link = await seedLink(world, OWNER_LEARNER);
    const res = await sendJson(world.app, {
      method: "POST",
      path: `/v1/links/${link.linkId}/confirm`,
      anonymous: true,
      headers: { origin: TEST_WEB_ORIGIN },
    });
    expect(res.status).toBe(401);
  });
});
