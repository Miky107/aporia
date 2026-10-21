// Challenge routes (SPEC-08 §4): the interleaved up-next read, the attempt and its reply, and the due count in the
// review summary. Challenges are seeded through the composed persistence; attempts run through the scripted runtime.
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { systemClock } from "../../adapters/system/clock.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import { createChallengeTrack } from "../../domain/challenge/challenge-track.js";
import { createReviewItem } from "../../domain/review/review-item.js";
import { createMemoryPersistence } from "../../infrastructure/memory/persistence.js";
import type { Persistence } from "../../ports/persistence.js";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson } from "../../test-support/http.js";
import { MOMENT_TITLE, seedMoment, seedOwnedThread } from "../../test-support/idor-fixtures.js";
import { OWNER_LEARNER, tokenFor } from "../../test-support/tokens.js";

const DAY_MS = 86_400_000;
const PROBLEM =
  "A tank fills at a changing rate. Estimate how much water is in it after one hour, and say how.";
/** The criteria, the computed answer, the schedule and any verdict stay on the server. */
const INTERNAL =
  /\b(lookFor|criteria|expr|stability|difficulty|outcome|correct|wrong|verdict|score)\b/iu;

const roots: TestApp[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((testApp) => testApp.root.shutdown()));
});

interface World {
  readonly app: TestApp["app"];
  readonly root: TestApp["root"];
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
  return { app: testApp.app, root: testApp.root, persistence };
}

async function ownerIdOf(world: World): Promise<string> {
  const principal = await world.root.auth.resolvePrincipal(
    await tokenFor(world.app, OWNER_LEARNER),
  );
  if (principal === undefined) throw new Error("the owner token did not resolve");
  return principal.userId;
}

/** A prepared challenge that has been due for a day. */
async function seedChallenge(world: World): Promise<{ challengeId: string; threadId: string }> {
  const ownerId = await ownerIdOf(world);
  const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
  const track = createChallengeTrack({
    id: randomUUID(),
    ownerId,
    threadId: thread.threadId,
    conceptKey: "riemann-sums",
    conceptLabel: "Riemann sums",
    momentId: null,
    now: new Date(Date.now() - 2 * DAY_MS),
  });
  const stored = await world.persistence.challenges.ensure(track);
  await world.persistence.challenges.save({
    ...stored,
    lang: "en",
    current: {
      kind: "solve",
      frame: "problem",
      level: 2,
      support: "independent",
      problem: PROBLEM,
      lookFor: ["splits the hour into short intervals"],
      answer: null,
      check: null,
      setting: "water tank",
      itemHash: "h1",
    },
  });
  return { challengeId: stored.id, threadId: thread.threadId };
}

async function seedRecall(world: World): Promise<string> {
  const ownerId = await ownerIdOf(world);
  const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
  const momentId = await seedMoment(world.persistence, thread);
  const item = createReviewItem({
    id: randomUUID(),
    ownerId,
    threadId: thread.threadId,
    momentId,
    conceptLabel: "Limits",
    title: MOMENT_TITLE,
    now: new Date(Date.now() - 2 * DAY_MS),
  });
  await world.persistence.reviews.createItem(item);
  await world.persistence.reviews.setPrompt(ownerId, item.id, "What does the sum approach?");
  return item.id;
}

const get = (world: World, path: string) =>
  sendJson(world.app, { method: "GET", path: `/v1${path}`, as: OWNER_LEARNER });
const post = (world: World, path: string, body: Record<string, unknown>) =>
  sendJson(world.app, { method: "POST", path: `/v1${path}`, body, as: OWNER_LEARNER });

describe("GET /v1/review/up-next", () => {
  it("answers 204 when nothing is due", async () => {
    expect((await get(freshWorld(), "/review/up-next")).status).toBe(204);
  });

  it("serves a due challenge with the problem only", async () => {
    const world = freshWorld();
    const { challengeId } = await seedChallenge(world);
    const body = bodyOf(await get(world, "/review/up-next"));
    expect(body).toMatchObject({ kind: "challenge", recall: null });
    const challenge = body.challenge as Record<string, unknown>;
    expect(challenge).toMatchObject({ challengeId, problem: PROBLEM, support: "independent" });
    expect(JSON.stringify(body)).not.toMatch(INTERNAL);
  });

  it("interleaves: recall first, then the challenge once a recall was answered", async () => {
    const world = freshWorld();
    await seedChallenge(world);
    const itemId = await seedRecall(world);
    expect(bodyOf(await get(world, "/review/up-next")).kind).toBe("recall");
    await post(world, `/review/${itemId}/answer`, { answer: "it gets closer to the area" });
    expect(bodyOf(await get(world, "/review/up-next")).kind).toBe("challenge");
  });
});

describe("POST /v1/challenges/{challengeId}/attempt", () => {
  it("replies with what to look at next and when it comes back, never a verdict", async () => {
    const world = freshWorld();
    const { challengeId } = await seedChallenge(world);
    const res = await post(world, `/challenges/${challengeId}/attempt`, {
      answer: "slice the hour and add",
      input: "voice",
    });
    expect(res.status).toBe(200);
    const body = bodyOf(res);
    expect(Object.keys(body).sort()).toEqual([
      "challengeId",
      "guided",
      "mode",
      "nextDueAt",
      "reply",
    ]);
    expect(body).toMatchObject({ challengeId, mode: "follow_up", guided: null });
    expect(JSON.stringify(body)).not.toMatch(INTERNAL);
    expect((await get(world, "/review/up-next")).status).toBe(204);
  });

  it("answers 409 when the challenge has no problem yet", async () => {
    const world = freshWorld();
    const ownerId = await ownerIdOf(world);
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    const track = createChallengeTrack({
      id: randomUUID(),
      ownerId,
      threadId: thread.threadId,
      conceptKey: "limits",
      conceptLabel: "Limits",
      momentId: null,
      now: new Date(),
    });
    await world.persistence.challenges.ensure(track);
    const res = await post(world, `/challenges/${track.id}/attempt`, { answer: "x" });
    expect(res.status).toBe(409);
  });
});

describe("GET /v1/review/summary", () => {
  it("counts due challenges next to due recall prompts", async () => {
    const world = freshWorld();
    await seedChallenge(world);
    expect(bodyOf(await get(world, "/review/summary"))).toMatchObject({
      dueCount: 0,
      challengeDueCount: 1,
    });
  });
});
