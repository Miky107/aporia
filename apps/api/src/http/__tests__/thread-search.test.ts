// Thread search over titles and rolling summaries (ADR-024). The memory store stands in for the db full-text match, so these
// tests pin the contract: every word must match, archived threads stay out unless asked for, foreign threads never appear,
// and `/threads/search` is not swallowed by the `/threads/{threadId}` route.
import { afterEach, describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { systemClock } from "../../adapters/system/clock.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import { createMemoryPersistence } from "../../infrastructure/memory/persistence.js";
import type { Persistence } from "../../ports/persistence.js";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson } from "../../test-support/http.js";
import { OWNER_LEARNER, tokenFor } from "../../test-support/tokens.js";

const FOREIGN_LEARNER = "learner-2";

const roots: TestApp[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((testApp) => testApp.root.shutdown()));
});

interface World {
  readonly app: TestApp["app"];
  readonly persistence: Persistence;
  readonly auth: TestApp["root"]["auth"];
}

interface Brief {
  readonly id: string;
  readonly title: string;
}

function freshWorld(): World {
  const persistence = createMemoryPersistence({
    clock: systemClock,
    ids: uuidGenerator,
    logger: silentLogger,
  });
  const testApp = createTestApp({ persistence });
  roots.push(testApp);
  return { app: testApp.app, persistence, auth: testApp.root.auth };
}

async function createThread(world: World, learner: string, goal: string): Promise<string> {
  const result = await sendJson(world.app, {
    method: "POST",
    path: "/v1/threads",
    body: { goal },
    as: learner,
  });
  return String(bodyOf(result).id);
}

/** The account id the learner's token resolves to. Summaries are keyed by it, not by the learner's email label. */
async function ownerIdOf(world: World, learner: string): Promise<string> {
  const principal = await world.auth.resolvePrincipal(await tokenFor(world.app, learner));
  if (principal === undefined)
    throw new Error("the learner's token did not resolve to a principal");
  return principal.userId;
}

async function saveSummary(world: World, threadId: string, text: string): Promise<void> {
  await world.persistence.notebook.saveSummary(await ownerIdOf(world, OWNER_LEARNER), threadId, {
    text,
    lang: "en",
    updatedAt: new Date(),
    throughEventId: null,
    eventIds: [],
  });
}

function search(world: World, qs: string) {
  return sendJson(world.app, { method: "GET", path: `/v1/threads/search${qs}`, as: OWNER_LEARNER });
}

/** The ids of a search answer. The body is an array, so `bodyOf` does not apply. */
function idsOf(result: { readonly body: unknown }): string[] {
  return (result.body as Brief[]).map((thread) => thread.id);
}

describe("GET /v1/threads/search", () => {
  it("matches a title case-insensitively and answers an array of thread views", async () => {
    const world = freshWorld();
    const id = await createThread(world, OWNER_LEARNER, "Epsilon and DELTA");
    await createThread(world, OWNER_LEARNER, "Integrals");

    const result = await search(world, "?q=delta");
    expect(result.status).toBe(200);
    expect(Array.isArray(result.body)).toBe(true);
    expect(idsOf(result)).toEqual([id]);
    expect((result.body as Brief[])[0]).toMatchObject({ id, title: "Epsilon and DELTA" });
  });

  it("matches the rolling summary as well as the title", async () => {
    const world = freshWorld();
    const id = await createThread(world, OWNER_LEARNER, "Sequences");
    await createThread(world, OWNER_LEARNER, "Integrals");
    await saveSummary(world, id, "The learner saw a sequence converge.");

    expect(idsOf(await search(world, "?q=CONVERGE"))).toEqual([id]);
  });

  it("requires every word of the query to match, in the title or the summary", async () => {
    const world = freshWorld();
    const frontier = await createThread(world, OWNER_LEARNER, "Delta frontier");
    const both = await createThread(world, OWNER_LEARNER, "Delta");
    await saveSummary(world, both, "A series that may converge.");

    expect(idsOf(await search(world, "?q=delta+converge"))).toEqual([both]);
    expect(idsOf(await search(world, "?q=delta%20frontier"))).toEqual([frontier]);
    expect(idsOf(await search(world, "?q=nothing%20like%20this"))).toEqual([]);
  });

  it("leaves archived threads out unless the state asks for them", async () => {
    const world = freshWorld();
    const active = await createThread(world, OWNER_LEARNER, "Delta active");
    const archived = await createThread(world, OWNER_LEARNER, "Delta old");
    await sendJson(world.app, {
      method: "POST",
      path: `/v1/threads/${archived}/archive`,
      as: OWNER_LEARNER,
    });

    expect(idsOf(await search(world, "?q=delta"))).toEqual([active]);
    expect(idsOf(await search(world, "?q=delta&state=archived"))).toEqual([archived]);
  });
});

describe("GET /v1/threads/search limits, ownership and validation", () => {
  it("returns at most the requested number of threads", async () => {
    const world = freshWorld();
    for (const goal of ["Delta one", "Delta two", "Delta three"])
      await createThread(world, OWNER_LEARNER, goal);

    expect(idsOf(await search(world, "?q=delta&limit=2"))).toHaveLength(2);
    expect(idsOf(await search(world, "?q=delta"))).toHaveLength(3);
  });

  it("never returns another learner's threads", async () => {
    const world = freshWorld();
    const own = await createThread(world, OWNER_LEARNER, "Delta mine");
    await createThread(world, FOREIGN_LEARNER, "Delta theirs");

    expect(idsOf(await search(world, "?q=delta"))).toEqual([own]);
  });

  it("rejects a blank or missing query, and a limit that is not 1 to 200, as invalid", async () => {
    const world = freshWorld();
    for (const qs of ["", "?q=", "?q=%20%20", "?limit=5"]) {
      expect((await search(world, qs)).status).toBe(400);
    }
    for (const limit of ["0", "201", "abc"]) {
      expect((await search(world, `?q=delta&limit=${limit}`)).status).toBe(400);
    }
  });
});
