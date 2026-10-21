// Review routes (SPEC-08, SPEC-15 Phase II): the next due prompt, the answer and its reply, the summary, and the cross-thread
// page. Replies and summaries carry dates and counts only, never a grade. Items are seeded through the composed persistence;
// the answer runs through the scripted runtime's retention tasks.
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { systemClock } from "../../adapters/system/clock.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import { createReviewItem } from "../../domain/review/review-item.js";
import { createMemoryPersistence } from "../../infrastructure/memory/persistence.js";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson } from "../../test-support/http.js";
import {
  MOMENT_TITLE,
  seedMoment,
  seedOwnedThread,
  type OwnedThread,
} from "../../test-support/idor-fixtures.js";
import { OWNER_LEARNER, tokenFor } from "../../test-support/tokens.js";
import type { Persistence } from "../../ports/persistence.js";

const DAY_MS = 24 * 60 * 60_000;
const PROMPT = "If you use more rectangles, what happens to the sum? Say what you expect and why.";
const ANSWER = "more rectangles, so the sum gets closer to the area";
/** Words a reply or summary must never carry: the grade, the outcome and the schedule stay on the server. */
const INTERNAL_WORDS = /\b(correct|wrong|grade|score|outcome|stability|difficulty|verdict)\b/iu;

const roots: TestApp[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((testApp) => testApp.root.shutdown()));
});

interface World {
  readonly app: TestApp["app"];
  readonly root: TestApp["root"];
  readonly persistence: Persistence;
}

/** A composed app on fresh memory persistence, shared with the test so it can seed review items directly. */
function freshWorld(): World {
  const persistence = createMemoryPersistence({
    clock: systemClock,
    ids: uuidGenerator,
    logger: silentLogger,
  });
  const testApp = createTestApp({ persistence });
  roots.push(testApp);
  return { app: testApp.app, root: testApp.root, persistence };
}

async function ownerIdOf(world: World): Promise<string> {
  const principal = await world.root.auth.resolvePrincipal(
    await tokenFor(world.app, OWNER_LEARNER),
  );
  if (principal === undefined) throw new Error("the owner token did not resolve to a principal");
  return principal.userId;
}

/**
 * One review item on a figure of a new thread of the owner's. Created `ageMs` ago, so it is due when `ageMs` is at least a
 * day. A null prompt leaves the item unprepared, which keeps it out of every due read.
 */
async function seedItem(
  world: World,
  ageMs: number,
  prompt: string | null = PROMPT,
): Promise<{ itemId: string; thread: OwnedThread }> {
  const ownerId = await ownerIdOf(world);
  const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
  const momentId = await seedMoment(world.persistence, thread);
  const item = createReviewItem({
    id: randomUUID(),
    ownerId,
    threadId: thread.threadId,
    momentId,
    conceptLabel: "Riemann sums",
    title: MOMENT_TITLE,
    now: new Date(Date.now() - ageMs),
  });
  await world.persistence.reviews.createItem(item);
  if (prompt !== null) await world.persistence.reviews.setPrompt(ownerId, item.id, prompt);
  return { itemId: item.id, thread };
}

function get(world: World, path: string) {
  return sendJson(world.app, { method: "GET", path: `/v1${path}`, as: OWNER_LEARNER });
}

describe("GET /v1/review/next", () => {
  it("answers 204 when nothing is due", async () => {
    const world = freshWorld();
    expect((await get(world, "/review/next")).status).toBe(204);
  });

  it("returns the due prompt, and only its prompt fields", async () => {
    const world = freshWorld();
    const { itemId } = await seedItem(world, 2 * DAY_MS);
    const res = await get(world, "/review/next");
    expect(res.status).toBe(200);
    const body = bodyOf(res);
    expect(Object.keys(body).sort()).toEqual([
      "conceptLabel",
      "dueAt",
      "itemId",
      "momentId",
      "text",
    ]);
    expect(body).toMatchObject({ itemId, text: PROMPT, conceptLabel: "Riemann sums" });
  });

  it("does not offer an item that has no prompt yet", async () => {
    const world = freshWorld();
    await seedItem(world, 2 * DAY_MS, null);
    expect((await get(world, "/review/next")).status).toBe(204);
  });
});

describe("POST /v1/review/{itemId}/answer", () => {
  it("replies with the next date and no grade, verdict or schedule internals", async () => {
    const world = freshWorld();
    const { itemId } = await seedItem(world, 2 * DAY_MS);
    const res = await sendJson(world.app, {
      method: "POST",
      path: `/v1/review/${itemId}/answer`,
      body: { answer: ANSWER },
      as: OWNER_LEARNER,
    });
    expect(res.status).toBe(200);
    const body = bodyOf(res);
    expect(Object.keys(body).sort()).toEqual(["itemId", "mode", "nextDueAt", "reply"]);
    expect(body.itemId).toBe(itemId);
    expect(typeof body.reply).toBe("string");
    expect(["clarify", "follow_up", "move_on"]).toContain(body.mode);
    expect(Date.parse(String(body.nextDueAt))).toBeGreaterThan(Date.now() - 1000);
    expect(JSON.stringify(body)).not.toMatch(INTERNAL_WORDS);
  });

  it("rejects an empty answer as invalid", async () => {
    const world = freshWorld();
    const { itemId } = await seedItem(world, 2 * DAY_MS);
    const res = await sendJson(world.app, {
      method: "POST",
      path: `/v1/review/${itemId}/answer`,
      body: { answer: "   " },
      as: OWNER_LEARNER,
    });
    expect(res.status).toBe(400);
  });

  it("answers 409 for an item that has no prompt yet", async () => {
    const world = freshWorld();
    const { itemId } = await seedItem(world, 2 * DAY_MS, null);
    const res = await sendJson(world.app, {
      method: "POST",
      path: `/v1/review/${itemId}/answer`,
      body: { answer: ANSWER },
      as: OWNER_LEARNER,
    });
    expect(res.status).toBe(409);
  });

  it("answers 404 for an item the owner does not have", async () => {
    const world = freshWorld();
    const res = await sendJson(world.app, {
      method: "POST",
      path: `/v1/review/${randomUUID()}/answer`,
      body: { answer: ANSWER },
      as: OWNER_LEARNER,
    });
    expect(res.status).toBe(404);
  });
});

describe("GET /v1/review/summary", () => {
  it("counts only the due prepared items, and dates the next one", async () => {
    const world = freshWorld();
    await seedItem(world, 2 * DAY_MS);
    await seedItem(world, 0);
    await seedItem(world, 2 * DAY_MS, null);
    const body = bodyOf(await get(world, "/review/summary"));
    expect(body.dueCount).toBe(1);
    expect(typeof body.nextDueAt).toBe("string");
    expect(Date.parse(String(body.nextDueAt))).toBeGreaterThan(Date.now());
    expect(JSON.stringify(body)).not.toMatch(INTERNAL_WORDS);
  });

  it("reports zero and null when nothing is scheduled", async () => {
    const world = freshWorld();
    expect(bodyOf(await get(world, "/review/summary"))).toEqual({
      dueCount: 0,
      challengeDueCount: 0,
      nextDueAt: null,
    });
  });
});

describe("GET /v1/notebook/review", () => {
  it("pages the due items across threads, and leaves out unprepared and not-yet-due items", async () => {
    const world = freshWorld();
    const first = await seedItem(world, 3 * DAY_MS);
    const second = await seedItem(world, 2 * DAY_MS);
    await seedItem(world, 2 * DAY_MS, null);
    await seedItem(world, 0);
    const page = bodyOf(await get(world, "/notebook/review?limit=1"));
    expect(page.items).toMatchObject([
      { itemId: first.itemId, threadId: first.thread.threadId, text: PROMPT },
    ]);
    expect(typeof page.nextCursor).toBe("string");
    const rest = bodyOf(
      await get(
        world,
        `/notebook/review?limit=1&cursor=${encodeURIComponent(String(page.nextCursor))}`,
      ),
    );
    expect(rest.items).toMatchObject([{ itemId: second.itemId, threadId: second.thread.threadId }]);
    expect(rest.nextCursor).toBeNull();
  });

  it("rejects a limit outside 1 to 200 as invalid", async () => {
    const world = freshWorld();
    expect((await get(world, "/notebook/review?limit=0")).status).toBe(400);
    expect((await get(world, "/notebook/review?limit=201")).status).toBe(400);
  });
});
