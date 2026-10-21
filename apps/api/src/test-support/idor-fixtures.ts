// Owner-side seeding for the IDOR test (http/__tests__/idor.test.ts). Each fixture creates one resource that belongs to the
// owner learner, through the public API or the composed persistence, and names the path parameters that address it.
// The test then sends the same request as a foreign learner (expects 404 and no owner content) and as the owner (expects 2xx).
import { randomUUID } from "node:crypto";
import type { Moment } from "@aporia/core/generated";
import type { Hono } from "hono";
import type { AuthApi } from "../application/auth/auth-api.js";
import type { ExportService } from "../application/export/export-service.js";
import { createChallengeTrack } from "../domain/challenge/challenge-track.js";
import { createReviewItem } from "../domain/review/review-item.js";
import type { AppEnv } from "../http/env.js";
import type { MemoryConceptLinkStore } from "../infrastructure/memory/concept-links.js";
import { EXPORT_JOB_KIND } from "../ports/export.js";
import { RIEMANN_SPEC } from "./scene-fixture.js";
import type { JobQueue } from "../ports/jobs.js";
import type { Persistence } from "../ports/persistence.js";
import { SESSION_COOKIE } from "../http/cookies.js";
import { TEST_WEB_ORIGIN } from "./app.js";
import { authorizationFor, bodyOf, sendJson } from "./http.js";
import { utteranceBody } from "./scenario.js";
import { SANDBOX_CODE, seedSandbox } from "./sandbox-fixtures.js";
import { OWNER_LEARNER, TEST_PASSWORD, tokenFor } from "./tokens.js";
import { onProviderConnection } from "./idor-provider-fixtures.js";

export interface IdorWorld {
  readonly app: Hono<AppEnv>;
  readonly persistence: Persistence;
  /** The composed job queue, for seeding a job owned by the owner. */
  readonly jobs: JobQueue;
  /** Resolves the owner's token to the account id that jobs are keyed by. */
  readonly auth: AuthApi;
  /** Runs the export bundle handler directly, as the worker would, so an owner's export becomes ready. */
  readonly exports: ExportService;
}

export interface OwnedThread {
  readonly threadId: string;
  readonly sessionId: string;
  /** A unique goal, so a leaked thread body is detectable. */
  readonly goal: string;
}

export interface IdorSeed {
  /** Values for the `:param` segments of the route, keyed by parameter name. */
  readonly params: Partial<Record<string, string>>;
  /** Sent unchanged as the owner and as the foreign learner. */
  readonly body: Record<string, unknown> | undefined;
  /** Query string values, such as a download token. Sent unchanged as the owner and as the foreign learner. */
  readonly query?: Readonly<Record<string, string>>;
  /** Owner content. A foreign response that contains any of these strings leaked it. */
  readonly secrets: readonly string[];
}

export interface IdorFixture {
  readonly seed: (world: IdorWorld) => Promise<IdorSeed>;
  /** A body the test does not read in full: an SSE stream never ends, and a bundle download is binary. The status is read and, on success, the body is cancelled. */
  readonly streaming?: boolean;
  /**
   * A known defect that keeps the owner from getting 2xx, with the owning workstream. The owner must then get 500 and the
   * foreign-learner checks still apply in full. The test fails once the owner path stops returning 500, so remove the entry then.
   */
  readonly ownerKnownGap?: string;
  /** The route answers only a browser session (ADR-025 cancel), so the probe is sent with a session cookie, never a token. */
  readonly session?: boolean;
}

export const MOMENT_TITLE = "Curve of f(x) for the IDOR test";

/** Creates a thread with a unique goal and starts a session on it, as `learner`. */
export async function seedOwnedThread(app: Hono<AppEnv>, learner: string): Promise<OwnedThread> {
  const goal = `Goal ${randomUUID()}`;
  const created = await sendJson(app, {
    method: "POST",
    path: "/v1/threads",
    body: { goal },
    as: learner,
  });
  const threadId = String(bodyOf(created).id);
  const started = await sendJson(app, {
    method: "POST",
    path: `/v1/threads/${threadId}/sessions`,
    as: learner,
  });
  return { threadId, sessionId: String(bodyOf(started).sessionId), goal };
}

/**
 * Puts a moment into the thread through the tutor's store, which is how a settled turn stores one. `createdAt` orders the
 * moment pages, so paging tests pass distinct times.
 */
export async function seedMoment(
  persistence: Persistence,
  thread: OwnedThread,
  createdAt: Date = new Date(),
): Promise<string> {
  const id = randomUUID();
  const moment = {
    id,
    threadId: thread.threadId,
    sessionId: thread.sessionId,
    turnId: randomUUID(),
    parentMomentId: null,
    title: MOMENT_TITLE,
    figNumber: await persistence.tutor.moments.nextFigNumber(thread.threadId),
    spec: RIEMANN_SPEC,
    userParams: {},
    createdAt,
  } as unknown as Moment;
  await persistence.tutor.moments.put(moment);
  return id;
}

const onThread = (body?: Record<string, unknown>): IdorFixture => ({
  seed: async (world) => {
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    return { params: { threadId: thread.threadId }, body, secrets: [thread.goal] };
  },
});

const onSession = (body?: Record<string, unknown>): IdorFixture => ({
  seed: async (world) => {
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    return { params: { sessionId: thread.sessionId }, body, secrets: [thread.goal] };
  },
});

const onMoment: IdorFixture = {
  seed: async (world) => {
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    const momentId = await seedMoment(world.persistence, thread);
    return {
      params: { sessionId: thread.sessionId, momentId },
      body: undefined,
      secrets: [thread.goal, MOMENT_TITLE],
    };
  },
};

/** The account id the owner's token resolves to. Jobs and exports are keyed by it. */
async function ownerUserId(world: IdorWorld): Promise<string> {
  const principal = await world.auth.resolvePrincipal(await tokenFor(world.app, OWNER_LEARNER));
  if (principal === undefined) throw new Error("the owner's token did not resolve to a principal");
  return principal.userId;
}

/** A queued job owned by the owner. The job view omits the payload, so the marker checks that it does not leak. */
const onJob: IdorFixture = {
  seed: async (world) => {
    const marker = `Payload ${randomUUID()}`;
    const job = await world.jobs.enqueue("idor.test", await ownerUserId(world), { marker });
    return { params: { jobId: job.id }, body: undefined, secrets: [marker] };
  },
};

/** A thread with one stored curriculum version, so the owner's read succeeds. A foreign learner gets 404 for the thread. */
const onCurriculum: IdorFixture = {
  seed: async (world) => {
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    await world.persistence.curriculum.insertVersion(await ownerUserId(world), {
      threadId: thread.threadId,
      inputHash: "0".repeat(64),
      jobId: null,
      draft: {},
      compiled: {
        concepts: [
          {
            key: "seeded-concept",
            title: "Seeded concept",
            summary: "Seeded summary",
            sectionIds: ["s1"],
          },
        ],
        prerequisites: [],
        path: ["seeded-concept"],
        representations: [],
        repairs: [],
      },
    });
    return {
      params: { threadId: thread.threadId },
      body: undefined,
      secrets: [thread.goal, "Seeded summary"],
    };
  },
};

/** Requests an export as the owner and returns its id. It stays queued until its bundle job runs. */
async function requestOwnerExport(app: Hono<AppEnv>): Promise<string> {
  const requested = await sendJson(app, {
    method: "POST",
    path: "/v1/me/export",
    as: OWNER_LEARNER,
  });
  return String(bodyOf(requested).id);
}

/** An export the owner requested. A foreign learner gets 404 for it, and the owner gets its status. */
const onExport: IdorFixture = {
  seed: async (world) => {
    const exportId = await requestOwnerExport(world.app);
    return { params: { exportId }, body: undefined, secrets: [] };
  },
};

/** Requests an export and runs its bundle job as the worker would, so the export is ready for a download. */
async function readyOwnerExport(world: IdorWorld): Promise<string> {
  const exportId = await requestOwnerExport(world.app);
  await world.exports.bundleHandler(
    {
      id: randomUUID(),
      kind: EXPORT_JOB_KIND,
      ownerId: await ownerUserId(world),
      payload: { exportId },
      attempt: 1,
      status: "running",
      progress: null,
      resultRef: null,
    },
    { signal: new AbortController().signal, progress: () => Promise.resolve() },
  );
  return exportId;
}

/** The single-use download token that a ready export issues on each status read by its owner. */
async function downloadTokenOf(app: Hono<AppEnv>, exportId: string): Promise<string> {
  const status = bodyOf(
    await sendJson(app, { method: "GET", path: `/v1/me/exports/${exportId}`, as: OWNER_LEARNER }),
  );
  const download = status.download as { token?: unknown } | undefined;
  if (typeof download?.token !== "string")
    throw new Error("the ready export did not issue a download token");
  return download.token;
}

/** A ready bundle. The download is keyed by the token as well as the id, so a foreign learner holding the token still gets 404. */
const onReadyExport: IdorFixture = {
  streaming: true,
  seed: async (world) => {
    const exportId = await readyOwnerExport(world);
    const token = await downloadTokenOf(world.app, exportId);
    return { params: { exportId }, query: { token }, body: undefined, secrets: [token] };
  },
};

const onStream: IdorFixture = {
  streaming: true,
  seed: async (world) => {
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    return { params: { sessionId: thread.sessionId }, body: undefined, secrets: [thread.goal] };
  },
};

/** A browser session for `learner`. An erasure request revokes the account's sessions, so each request takes a fresh one. */
async function browserCookieOf(world: IdorWorld, learner: string): Promise<string> {
  await tokenFor(world.app, learner);
  const login = await world.auth.login({
    email: `${learner}@example.test`,
    password: TEST_PASSWORD,
    ip: undefined,
    userAgent: undefined,
  });
  if (login.kind !== "ok") throw new Error(`login for ${learner} returned ${login.kind}`);
  return `${SESSION_COOKIE}=${login.sessionToken}`;
}

/** Requests the owner's account erasure through a browser session, as the route requires, and returns its id. */
async function requestOwnerErasure(world: IdorWorld): Promise<string> {
  const cookie = await browserCookieOf(world, OWNER_LEARNER);
  const res = await sendJson(world.app, {
    method: "POST",
    path: "/v1/me/erase",
    body: { scope: "account" },
    anonymous: true,
    headers: { cookie, origin: TEST_WEB_ORIGIN },
  });
  if (res.status !== 202)
    throw new Error(`the owner's erasure request answered ${String(res.status)}`);
  return String(bodyOf(res)["id"]);
}

/** The erasure request revokes the account's personal access tokens, so the owner's read goes with a fresh browser session. */
const onErasure: IdorFixture = {
  session: true,
  seed: async (world) => ({
    params: { erasureId: await requestOwnerErasure(world) },
    body: undefined,
    secrets: [],
  }),
};

/** Cancel is session-only, so the owner's cancel is sent with a fresh session, which the grace period allows. */
const onSessionErasure: IdorFixture = {
  session: true,
  seed: async (world) => ({
    params: { erasureId: await requestOwnerErasure(world) },
    body: undefined,
    secrets: [],
  }),
};

/**
 * A text material the owner uploaded through POST /v1/materials (ADR-042). The filename is owner content: a foreign reply
 * must not carry it. The upload answers 202 with the material view, whose id addresses it.
 */
const onMaterial: IdorFixture = {
  seed: async (world) => {
    const filename = `notes-${randomUUID()}.txt`;
    const authorization = await authorizationFor(world.app, { as: OWNER_LEARNER });
    const response = await world.app.request("/v1/materials", {
      method: "POST",
      headers: {
        authorization: authorization ?? "",
        "content-type": "text/plain",
        "x-filename": filename,
      },
      body: "Limits describe what a function approaches.",
    });
    if (response.status !== 202)
      throw new Error(`the owner's material upload answered ${String(response.status)}`);
    const created = (await response.json()) as { id: string };
    return { params: { materialId: created.id }, body: undefined, secrets: [filename] };
  },
};

const REVIEW_PROMPT = `Why does a limit exist? ${randomUUID()}`;

/** A prepared review item on a figure of the owner's thread. A foreign learner gets 404; the owner's answer is replied to. */
const onReviewItem: IdorFixture = {
  seed: async (world) => {
    const ownerId = await ownerUserId(world);
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    const momentId = await seedMoment(world.persistence, thread);
    const item = createReviewItem({
      id: randomUUID(),
      ownerId,
      threadId: thread.threadId,
      momentId,
      conceptLabel: "Riemann sums",
      title: MOMENT_TITLE,
      now: new Date(),
    });
    await world.persistence.reviews.createItem(item);
    await world.persistence.reviews.setPrompt(ownerId, item.id, REVIEW_PROMPT);
    return {
      params: { itemId: item.id },
      body: { answer: "more rectangles, so it gets closer" },
      secrets: [REVIEW_PROMPT],
    };
  },
};

const CHALLENGE_PROBLEM = `A water tank fills at a changing rate; estimate the volume after an hour. ${randomUUID()}`;

/** A prepared challenge on a concept of the owner's thread. A foreign learner gets 404; the owner's attempt is replied to. */
const onChallenge: IdorFixture = {
  seed: async (world) => {
    const ownerId = await ownerUserId(world);
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    const track = createChallengeTrack({
      id: randomUUID(),
      ownerId,
      threadId: thread.threadId,
      conceptKey: "riemann-sums",
      conceptLabel: "Riemann sums",
      momentId: null,
      now: new Date(),
    });
    const stored = await world.persistence.challenges.ensure(track);
    await world.persistence.challenges.save({
      ...stored,
      lang: "en",
      current: {
        kind: "solve",
        frame: "problem",
        level: stored.level,
        support: "independent",
        problem: CHALLENGE_PROBLEM,
        lookFor: ["splits the hour into short intervals"],
        answer: null,
        check: null,
        setting: "water tank",
        itemHash: "idor-challenge",
      },
    });
    return {
      params: { challengeId: stored.id },
      body: { answer: "split the hour into slices and add rate times time" },
      secrets: [CHALLENGE_PROBLEM],
    };
  },
};

/** A suggested link between two concepts of the owner, seeded directly in the memory store the IDOR world composes. */
const onLink: IdorFixture = {
  seed: async (world) => {
    const ownerId = await ownerUserId(world);
    const thread = await seedOwnedThread(world.app, OWNER_LEARNER);
    const links = world.persistence.conceptLinks as MemoryConceptLinkStore;
    const nodeA = randomUUID();
    const nodeB = randomUUID();
    links.seedConcept(ownerId, nodeA, {
      title: "Limits",
      threadIds: [thread.threadId],
      embedding: [1, 0],
    });
    links.seedConcept(ownerId, nodeB, {
      title: "Continuity",
      threadIds: [thread.threadId],
      embedding: [0, 1],
    });
    const linkId = randomUUID();
    links.seedLink(ownerId, {
      id: linkId,
      sessionId: thread.sessionId,
      nodeAId: nodeA,
      nodeBId: nodeB,
      relation: "same_concept",
      mapping: null,
      status: "suggested",
      score: 0.91,
      origin: "system",
      suggestedEventId: randomUUID(),
      decidedEventId: null,
      recordedAt: new Date(),
      decidedAt: null,
    });
    return { params: { linkId }, body: undefined, secrets: ["Limits", "Continuity"] };
  },
};

const onSandbox = (body?: Record<string, unknown>): IdorFixture => ({
  seed: async (world) => ({
    params: { sandboxRef: (await seedSandbox(world)).sandboxRef },
    body,
    secrets: [SANDBOX_CODE],
  }),
});

/** Fixtures keyed by operationId. A principal route with a path parameter and no entry here fails the IDOR test. */
export const IDOR_FIXTURES: Partial<Record<string, IdorFixture>> = {
  getThreadsByThreadId: onThread(),
  patchThreadsByThreadId: onThread({ title: "Renamed by the owner" }),
  postThreadsByThreadIdArchive: onThread(),
  postThreadsByThreadIdUnarchive: onThread(),
  getThreadsByThreadIdSessions: onThread(),
  getThreadsByThreadIdCurriculum: onCurriculum,
  postThreadsByThreadIdCurriculumCompile: onThread(),
  getThreadsByThreadIdCoverage: onThread(),
  postThreadsByThreadIdSessions: onThread(),
  getThreadsByThreadIdNotebook: onThread(),
  getThreadsByThreadIdMoments: onThread(),
  postReviewByItemIdAnswer: onReviewItem,
  postChallengesByChallengeIdAttempt: onChallenge,
  getSandboxesBySandboxRef: onSandbox(),
  postSandboxesBySandboxRefGap: onSandbox({ reason: "the code threw on load" }),
  postLinksByLinkIdConfirm: onLink,
  postLinksByLinkIdReject: onLink,
  getMaterialsByMaterialId: onMaterial,
  deleteMaterialsByMaterialId: onMaterial,
  getJobsByJobId: onJob,
  deleteJobsByJobId: onJob,
  postSessionsBySessionIdEnd: onSession(),
  postSessionsBySessionIdTurns: onSession(utteranceBody(1)),
  postSessionsBySessionIdMomentsByMomentIdFocus: onMoment,
  postSessionsBySessionIdMomentsByMomentIdPin: onMoment,
  getSessionsBySessionIdStream: onStream,
  getMeExportsByExportId: onExport,
  getMeExportsByExportIdDownload: onReadyExport,
  getMeEraseByErasureId: onErasure,
  postMeEraseByErasureIdCancel: onSessionErasure,
  deleteSettingsProvidersByProvider: onProviderConnection(),
  putSettingsProvidersByProviderModels: onProviderConnection({}),
  postSettingsProvidersByProviderTest: onProviderConnection(),
};

/**
 * Routes mounted outside the generated operation catalog, keyed "METHOD /template" (no /v1) and valued by operationId.
 * The SSE stream is served by the handler in app.ts and is documented in contracts/asyncapi.yaml (ADR-004).
 */
export const HAND_WRITTEN_OPERATIONS: Partial<Record<string, string>> = {
  "GET /sessions/{sessionId}/stream": "getSessionsBySessionIdStream",
};
