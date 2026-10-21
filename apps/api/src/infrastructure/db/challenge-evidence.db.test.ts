import { randomUUID } from "node:crypto";
import { assessmentEvidence, createRepositories, learners } from "@aporia/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { CHALLENGE_PREPARE_JOB, type ChallengeDeps } from "../../application/challenges/deps.js";
import { prepareChallenge } from "../../application/challenges/prepare.js";
import { createChallengeService } from "../../application/challenges/service.js";
import { syncChallenges } from "../../application/challenges/sync.js";
import type { ChallengeTrack } from "../../domain/challenge/challenge-track.js";
import type { Persistence } from "../../ports/persistence.js";
import { createFakeJobQueue } from "../../test-support/fake-jobs.js";
import type { Moment } from "@aporia/core/generated";
import { createFakeChallengeModel } from "../memory/fake-challenge-model.js";
import { createDbPersistence } from "./index.js";
import { createTestFieldCipher } from "./testing/cipher.js";
import {
  isDockerAvailable,
  SKIP_REASON,
  startTestDatabase,
  type TestDatabase,
} from "./testing/postgres.js";

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 120_000;
const DAY_MS = 86_400_000;
const FIGURE_TITLE = "Eight thin rectangles under a rising curve";

type Clock = { now: () => Date };

let now = new Date();
const clock: Clock = { now: () => now };
const cipher = createTestFieldCipher();

/** A figure on a recorded turn: the db moment row references its user.utterance event. */
async function figureOn(
  persistence: Persistence,
  threadId: string,
  sessionId: string,
): Promise<string> {
  const turnId = persistence.turnIds.next();
  await persistence.events.record({
    sessionId,
    id: turnId,
    type: "user.utterance",
    payload: { text: "show me" },
  });
  const id = randomUUID();
  const moment = {
    id,
    threadId,
    sessionId,
    turnId,
    parentMomentId: null,
    title: FIGURE_TITLE,
    spec: { version: "1" },
    userParams: {},
    figNumber: 1,
  };
  await persistence.tutor.moments.put(moment as unknown as Moment);
  return id;
}

function depsOf(
  persistence: Persistence,
  jobs: ReturnType<typeof createFakeJobQueue>,
  clock: Clock,
): ChallengeDeps {
  return {
    challenges: persistence.challenges,
    reviews: persistence.reviews,
    threads: persistence.threads,
    sessions: persistence.sessions,
    moments: persistence.moments,
    concepts: persistence.concepts,
    conceptNodes: persistence.conceptNodes,
    coverage: persistence.coverage,
    store: persistence.notebook,
    learnerEvents: persistence.learnerEvents,
    events: persistence.events,
    model: createFakeChallengeModel({ outcome: "full", certainty: "high" }),
    jobs,
    ids: { next: () => randomUUID() },
    clock,
    logger: silentLogger,
  };
}

function preparedId(jobs: ReturnType<typeof createFakeJobQueue>): string {
  const job = jobs.enqueued.find((item) => item.kind === CHALLENGE_PREPARE_JOB);
  if (job === undefined) throw new Error("sync enqueued no prepare job");
  return (job.payload as { challengeId: string }).challengeId;
}

/** Opens the worked concept's track on a fresh learner's figure and returns it with its owner. */
async function openTrack(
  database: TestDatabase,
  persistence: Persistence,
  jobs: ReturnType<typeof createFakeJobQueue>,
): Promise<{ owner: string; threadId: string; momentId: string; track: ChallengeTrack }> {
  const [row] = await database.admin.db
    .insert(learners)
    .values({ userId: randomUUID() })
    .returning({ id: learners.id });
  if (row === undefined) throw new Error("no learner");
  const thread = await persistence.threads.create({
    ownerId: row.id,
    goal: "Areas under curves",
    lang: "en",
  });
  const session = await persistence.sessions.start(row.id, thread.id);
  const momentId = await figureOn(persistence, thread.id, session.id);
  await syncChallenges(depsOf(persistence, jobs, clock), row.id);
  const [track] = await persistence.challenges.list(row.id);
  if (track === undefined) throw new Error("sync opened no track");
  return { owner: row.id, threadId: thread.id, momentId, track };
}

describe.skipIf(!isDockerAvailable())(
  `challenge evidence (PostgreSQL) ${isDockerAvailable() ? "" : `[${SKIP_REASON}]`}`,
  () => {
    let database: TestDatabase;
    let persistence: Persistence;

    beforeAll(async () => {
      database = await startTestDatabase();
      persistence = createDbPersistence({
        driver: database.driver,
        clock,
        logger: silentLogger,
        newId: randomUUID,
        cipher,
      });
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await database.stop();
    }, SETUP_TIMEOUT);

    it(
      "names the worked concept, then feeds the attempt into mastery, the evidence ledger and the concept labels",
      async () => {
        const jobs = createFakeJobQueue();
        const deps = depsOf(persistence, jobs, clock);
        const { owner, threadId, momentId, track } = await openTrack(database, persistence, jobs);
        expect(track).toMatchObject({ momentId, conceptLabel: "Areas under curves 1" });
        expect(track.conceptLabel).not.toBe(FIGURE_TITLE);
        expect(await persistence.concepts.conceptForMoment(owner, momentId)).toBe(
          "Areas under curves 1",
        );
        expect(await persistence.concepts.labelFor(owner, threadId, track.conceptKey)).toBe(
          "Areas under curves 1",
        );

        await prepareChallenge(deps, owner, preparedId(jobs));
        now = new Date(now.getTime() + 2 * DAY_MS);
        await createChallengeService(deps).attempt(
          owner,
          track.id,
          "Split it into strips and add them.",
          now,
        );

        const knId = await persistence.conceptNodes.nodeFor(
          owner,
          track.conceptKey,
          "ignored on a second call",
        );
        const repos = createRepositories(database.app.db, { cipher });
        expect((await repos.mastery.get(owner, knId))?.alpha).toBeGreaterThan(1);
        const ledger = await database.admin.db
          .select()
          .from(assessmentEvidence)
          .where(eq(assessmentEvidence.learnerId, owner));
        expect(ledger.map((row) => [row.knIds, row.kind, row.helpLevel])).toEqual([
          [[knId], "solve", 0],
        ]);
        expect((await repos.mastery.learningMetrics(owner)).transferRatio).toEqual({
          value: null,
          concepts: 0,
        });
      },
      TEST_TIMEOUT,
    );
  },
);
