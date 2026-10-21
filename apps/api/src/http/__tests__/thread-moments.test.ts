// Thread moments (keyset paging, newest first, with `latest` on every page) and the bounded thread notebook. Moments are
// seeded through the composed persistence with distinct times, so the page order is fixed by the test, not by the clock.
import { afterEach, describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { systemClock } from "../../adapters/system/clock.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import { createMemoryPersistence } from "../../infrastructure/memory/persistence.js";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson } from "../../test-support/http.js";
import { seedMoment, seedOwnedThread, type OwnedThread } from "../../test-support/idor-fixtures.js";
import { RIEMANN_SPEC } from "../../test-support/scene-fixture.js";
import { OWNER_LEARNER } from "../../test-support/tokens.js";
import type { Persistence } from "../../ports/persistence.js";

const roots: TestApp[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((testApp) => testApp.root.shutdown()));
});

interface World {
  readonly app: TestApp["app"];
  readonly persistence: Persistence;
}

function freshWorld(): World {
  const persistence = createMemoryPersistence({
    clock: systemClock,
    ids: uuidGenerator,
    logger: silentLogger,
  });
  const testApp = createTestApp({ persistence });
  roots.push(testApp);
  return { app: testApp.app, persistence };
}

function get(world: World, path: string) {
  return sendJson(world.app, { method: "GET", path: `/v1${path}`, as: OWNER_LEARNER });
}

const idsOf = (body: Record<string, unknown>): string[] =>
  (body.items as Array<{ id: string }>).map((item) => item.id);

/** Three moments on one thread, oldest first, one second apart. Returns their ids in that order. */
async function seedThreeMoments(
  world: World,
  thread: OwnedThread,
  base: number,
): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < 3; i += 1)
    ids.push(await seedMoment(world.persistence, thread, new Date(base + i * 1000)));
  return ids;
}

describe("GET /v1/threads/{threadId}/moments", () => {
  it("pages newest first by keyset, and reports the same latest moment on every page", async () => {
    const world = freshWorld();
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    const [oldest, middle, newest] = await seedThreeMoments(
      world,
      thread,
      Date.now() - 10 * 60_000,
    );

    const first = bodyOf(await get(world, `/threads/${thread.threadId}/moments?limit=2`));
    expect(idsOf(first)).toEqual([newest, middle]);
    expect(first.latest).toMatchObject({ id: newest });
    expect(typeof first.nextCursor).toBe("string");

    const second = bodyOf(
      await get(
        world,
        `/threads/${thread.threadId}/moments?limit=2&cursor=${encodeURIComponent(String(first.nextCursor))}`,
      ),
    );
    expect(idsOf(second)).toEqual([oldest]);
    expect(second.nextCursor).toBeNull();
    expect(second.latest).toMatchObject({ id: newest });
  });

  it("returns the moment view with an ISO createdAt and no internal fields", async () => {
    const world = freshWorld();
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    const created = new Date(Date.now() - 60_000);
    const id = await seedMoment(world.persistence, thread, created);

    const body = bodyOf(await get(world, `/threads/${thread.threadId}/moments`));
    const [item] = body.items as Array<Record<string, unknown>>;
    expect(Object.keys(item ?? {}).sort()).toEqual([
      "createdAt",
      "figNumber",
      "id",
      "pinnedName",
      "sessionId",
      "threadId",
      "title",
      "turnId",
    ]);
    expect(item).toMatchObject({
      id,
      threadId: thread.threadId,
      sessionId: thread.sessionId,
      createdAt: created.toISOString(),
    });
    expect(JSON.stringify(body.items)).not.toMatch(/"(spec|userParams|parentMomentId)"/u);
  });
});

describe("GET /v1/threads/{threadId}/moments figure, empty thread and validation", () => {
  it("carries the figure on the latest moment, and only the reference on the items", async () => {
    const world = freshWorld();
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    const [, , newest] = await seedThreeMoments(world, thread, Date.now() - 10 * 60_000);

    const body = bodyOf(await get(world, `/threads/${thread.threadId}/moments`));
    expect(body.latest).toMatchObject({ id: newest, spec: RIEMANN_SPEC, userParams: {} });
    expect(Object.keys(body.latest as object).sort()).toEqual(
      [
        "createdAt",
        "figNumber",
        "id",
        "pinnedName",
        "sessionId",
        "spec",
        "threadId",
        "title",
        "turnId",
        "userParams",
      ].sort(),
    );
    expect(JSON.stringify(body.items)).not.toMatch(/"spec"/u);
  });

  it("answers an empty thread with no items, no cursor and no latest", async () => {
    const world = freshWorld();
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    expect(bodyOf(await get(world, `/threads/${thread.threadId}/moments`))).toEqual({
      items: [],
      nextCursor: null,
      latest: null,
    });
  });

  it("rejects a limit outside 1 to 200, and a limit that is not a number, as invalid", async () => {
    const world = freshWorld();
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    for (const limit of ["0", "201", "abc"]) {
      expect((await get(world, `/threads/${thread.threadId}/moments?limit=${limit}`)).status).toBe(
        400,
      );
    }
  });
});

describe("GET /v1/threads/{threadId}/notebook", () => {
  it("accepts limit and cursor, and answers a thread with no events with an empty, final page", async () => {
    const world = freshWorld();
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    const body = bodyOf(await get(world, `/threads/${thread.threadId}/notebook?limit=5`));
    expect(body).toMatchObject({ threadId: thread.threadId, explanations: [], nextCursor: null });
  });

  it("rejects a limit outside 1 to 200 as invalid", async () => {
    const world = freshWorld();
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    expect((await get(world, `/threads/${thread.threadId}/notebook?limit=0`)).status).toBe(400);
    expect((await get(world, `/threads/${thread.threadId}/notebook?limit=201`)).status).toBe(400);
  });
});
