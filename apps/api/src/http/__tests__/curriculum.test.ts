// Curriculum routes (ADR-036): the owner's reads, the query guard, the 404 for a missing version and for another learner's
// thread (IDOR), and the 202 compile that enqueues curriculum.compile under the thread's dedupe key. Threads and versions
// are seeded through the composed persistence, because POST /v1/threads is not a dependable seed for these tests.
import { randomUUID } from "node:crypto";
import { JobSchema } from "@aporia/core/generated";
import type { CompiledCurriculum } from "@aporia/graph";
import { afterEach, describe, expect, it, vi } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { systemClock } from "../../adapters/system/clock.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import { createMemoryPersistence } from "../../infrastructure/memory/persistence.js";
import { CURRICULUM_COMPILE_JOB_KIND } from "../../ports/curriculum.js";
import type { MaterialView } from "../../ports/materials.js";
import type { Persistence } from "../../ports/persistence.js";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson } from "../../test-support/http.js";
import { OWNER_LEARNER, tokenFor } from "../../test-support/tokens.js";

const FOREIGN_LEARNER = "learner-2";
const SUMMARY = "Seeded summary that only the owner may read";

const COMPILED: CompiledCurriculum = {
  concepts: [
    { key: "seeded-concept", title: "Seeded concept", summary: SUMMARY, sectionIds: ["s1"] },
  ],
  prerequisites: [],
  path: ["seeded-concept"],
  representations: [],
  repairs: [],
};

const roots: TestApp[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((testApp) => testApp.root.shutdown()));
});

interface World {
  readonly app: TestApp["app"];
  readonly root: TestApp["root"];
  readonly persistence: Persistence;
}

interface OwnedThread {
  readonly threadId: string;
  /** A unique goal, so a leaked thread body is detectable. */
  readonly goal: string;
}

/** A composed app on fresh memory persistence, shared with the test so it can seed threads and versions directly. */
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

/** The account id a learner's token resolves to. Threads and curriculum rows are keyed by it. */
async function accountIdOf(world: World, learner: string): Promise<string> {
  const principal = await world.root.auth.resolvePrincipal(await tokenFor(world.app, learner));
  if (principal === undefined)
    throw new Error(`the ${learner} token did not resolve to a principal`);
  return principal.userId;
}

/** A thread owned by the owner, written straight to the thread store. */
async function seedOwnedThread(world: World): Promise<OwnedThread> {
  const goal = `Goal ${randomUUID()}`;
  const ownerId = await accountIdOf(world, OWNER_LEARNER);
  const thread = await world.persistence.threads.create({ ownerId, goal, lang: null });
  return { threadId: thread.id, goal };
}

/** One stored curriculum version (version 1) on the owner's thread. */
async function seedCurriculum(world: World, threadId: string): Promise<void> {
  const ownerId = await accountIdOf(world, OWNER_LEARNER);
  await world.persistence.curriculum.insertVersion(ownerId, {
    threadId,
    inputHash: "0".repeat(64),
    jobId: null,
    draft: {},
    compiled: COMPILED,
  });
}

const curriculumPath = (threadId: string): string => `/v1/threads/${threadId}/curriculum`;
const coveragePath = (threadId: string): string => `/v1/threads/${threadId}/coverage`;
const compilePath = (threadId: string): string => `/v1/threads/${threadId}/curriculum/compile`;

describe("curriculum routes: query validation", () => {
  it.each(["0", "abc"])("answers 400 for version=%s", async (version) => {
    const world = freshWorld();
    const { threadId } = await seedOwnedThread(world);
    await seedCurriculum(world, threadId);
    const res = await sendJson(world.app, {
      method: "GET",
      path: `${curriculumPath(threadId)}?version=${version}`,
      as: OWNER_LEARNER,
    });
    expect(res.status).toBe(400);
    expect(bodyOf(res).type).toContain("validation-failed");
  });
});

describe("curriculum routes: missing curriculum", () => {
  it("answers 404 when the owner's thread has no curriculum version yet", async () => {
    const world = freshWorld();
    const { threadId } = await seedOwnedThread(world);
    const res = await sendJson(world.app, {
      method: "GET",
      path: curriculumPath(threadId),
      as: OWNER_LEARNER,
    });
    expect(res.status).toBe(404);
    expect(bodyOf(res).type).toContain("not-found");
  });

  it("answers 404 for a version number the thread does not have", async () => {
    const world = freshWorld();
    const { threadId } = await seedOwnedThread(world);
    await seedCurriculum(world, threadId);
    const res = await sendJson(world.app, {
      method: "GET",
      path: `${curriculumPath(threadId)}?version=2`,
      as: OWNER_LEARNER,
    });
    expect(res.status).toBe(404);
  });
});

describe("curriculum routes: another learner's thread", () => {
  it("hides the curriculum, the coverage and the compile of the owner's thread from a foreign learner", async () => {
    const world = freshWorld();
    const { threadId, goal } = await seedOwnedThread(world);
    await seedCurriculum(world, threadId);
    const enqueue = vi.spyOn(world.root.jobs, "enqueue");
    const owner = await sendJson(world.app, {
      method: "GET",
      path: curriculumPath(threadId),
      as: OWNER_LEARNER,
    });
    expect(owner.status).toBe(200);
    const foreign = [
      await sendJson(world.app, {
        method: "GET",
        path: curriculumPath(threadId),
        as: FOREIGN_LEARNER,
      }),
      await sendJson(world.app, {
        method: "GET",
        path: coveragePath(threadId),
        as: FOREIGN_LEARNER,
      }),
      await sendJson(world.app, {
        method: "POST",
        path: compilePath(threadId),
        as: FOREIGN_LEARNER,
      }),
    ];
    for (const reply of foreign) {
      expect(reply.status).toBe(404);
      expect(JSON.stringify(reply.body)).not.toContain(SUMMARY);
      expect(JSON.stringify(reply.body)).not.toContain(goal);
    }
    expect(enqueue).not.toHaveBeenCalled();
  });
});

/** A material of the learner as the materials service answers it; only the status varies between the tests. */
function materialOf(id: string, status: MaterialView["status"]): MaterialView {
  return {
    id,
    title: "Notes",
    kind: "markdown",
    origin: "upload",
    originUrl: null,
    mime: "text/markdown",
    sizeBytes: 100,
    status,
    failureCode: null,
    chunkCount: 1,
    summary: null,
    outline: [],
    createdAt: "2026-10-01T00:00:00.000Z",
  };
}

describe("curriculum routes: compile body", () => {
  it("accepts a goal and materials, and enqueues them under a key of their own", async () => {
    const world = freshWorld();
    const { threadId } = await seedOwnedThread(world);
    const ownerId = await accountIdOf(world, OWNER_LEARNER);
    const materialId = randomUUID();
    vi.spyOn(world.root.materials, "get").mockResolvedValue(materialOf(materialId, "ready"));
    const enqueue = vi.spyOn(world.root.jobs, "enqueue");
    const body = { goal: "Only derivatives", materialIds: [materialId] };
    const res = await sendJson(world.app, {
      method: "POST",
      path: compilePath(threadId),
      as: OWNER_LEARNER,
      body,
    });
    expect(res.status).toBe(202);
    expect(enqueue).toHaveBeenCalledWith(
      CURRICULUM_COMPILE_JOB_KIND,
      ownerId,
      { threadId, ...body },
      expect.objectContaining({
        dedupeKey: expect.stringMatching(/^curriculum\.compile:.+:[0-9a-f]{16}$/) as string,
      }),
    );
  });

  it("answers 404 for a material id the learner does not have, and enqueues nothing", async () => {
    const world = freshWorld();
    const { threadId } = await seedOwnedThread(world);
    const enqueue = vi.spyOn(world.root.jobs, "enqueue");
    const body = { materialIds: [randomUUID()] };
    const res = await sendJson(world.app, {
      method: "POST",
      path: compilePath(threadId),
      as: OWNER_LEARNER,
      body,
    });
    expect(res.status).toBe(404);
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe("curriculum routes: compile body refusals", () => {
  it("answers 422 for a named material that is still processing", async () => {
    const world = freshWorld();
    const { threadId } = await seedOwnedThread(world);
    const materialId = randomUUID();
    vi.spyOn(world.root.materials, "get").mockResolvedValue(materialOf(materialId, "queued"));
    const res = await sendJson(world.app, {
      method: "POST",
      path: compilePath(threadId),
      as: OWNER_LEARNER,
      body: { materialIds: [materialId] },
    });
    expect(res.status).toBe(422);
  });

  it("answers 400 for a body with unknown fields or an empty goal", async () => {
    const world = freshWorld();
    const { threadId } = await seedOwnedThread(world);
    const unknown = await sendJson(world.app, {
      method: "POST",
      path: compilePath(threadId),
      as: OWNER_LEARNER,
      body: { extra: true },
    });
    const empty = await sendJson(world.app, {
      method: "POST",
      path: compilePath(threadId),
      as: OWNER_LEARNER,
      body: { goal: "" },
    });
    expect([unknown.status, empty.status]).toEqual([400, 400]);
  });
});

describe("curriculum routes: compile", () => {
  it("answers 202 with a queued job and enqueues the compile under the thread's dedupe key", async () => {
    const world = freshWorld();
    const { threadId } = await seedOwnedThread(world);
    const ownerId = await accountIdOf(world, OWNER_LEARNER);
    const enqueue = vi.spyOn(world.root.jobs, "enqueue");
    const res = await sendJson(world.app, {
      method: "POST",
      path: compilePath(threadId),
      as: OWNER_LEARNER,
    });
    expect(res.status).toBe(202);
    const job = JobSchema.parse(res.body);
    expect(job).toMatchObject({ kind: CURRICULUM_COMPILE_JOB_KIND, status: "queued", attempt: 0 });
    expect(enqueue).toHaveBeenCalledWith(
      CURRICULUM_COMPILE_JOB_KIND,
      ownerId,
      { threadId },
      expect.objectContaining({ dedupeKey: `curriculum.compile:${threadId}` }),
    );
    expect(await world.root.jobs.get(ownerId, job.id)).toMatchObject({
      id: job.id,
      kind: CURRICULUM_COMPILE_JOB_KIND,
    });
  });

  it("returns the same open job when the compile is requested again", async () => {
    const world = freshWorld();
    const { threadId } = await seedOwnedThread(world);
    const first = await sendJson(world.app, {
      method: "POST",
      path: compilePath(threadId),
      as: OWNER_LEARNER,
    });
    const second = await sendJson(world.app, {
      method: "POST",
      path: compilePath(threadId),
      as: OWNER_LEARNER,
    });
    expect(second.status).toBe(202);
    expect(bodyOf(second).id).toBe(bodyOf(first).id);
  });
});
