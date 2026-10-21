/* eslint-disable max-lines-per-function -- one container-backed suite; the cases share its setup */
import { randomUUID } from "node:crypto";
import type { Moment } from "@aporia/core/generated";
import { createRepositories, learners } from "@aporia/db";
import type { SessionEventDraft } from "@aporia/tutor";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CATCH_UP_BATCH } from "../../application/notebook-catch-up.js";
import { createTestFieldCipher } from "./testing/cipher.js";
import type { Persistence } from "../../ports/persistence.js";
import { createDbPersistence } from "./index.js";
import {
  isDockerAvailable,
  SKIP_REASON,
  startTestDatabase,
  type TestDatabase,
} from "./testing/postgres.js";

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 120_000;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

const draft = (event: string, data: Record<string, unknown>): SessionEventDraft =>
  ({ event, data }) as unknown as SessionEventDraft;

describe.skipIf(!isDockerAvailable())(
  `db persistence (PostgreSQL) ${isDockerAvailable() ? "" : `[${SKIP_REASON}]`}`,
  () => {
    let database: TestDatabase;
    let persistence: Persistence;
    const cipher = createTestFieldCipher();

    const seedLearner = async (): Promise<string> => {
      const rows = await database.admin.db
        .insert(learners)
        .values({ userId: randomUUID() })
        .returning({ id: learners.id });
      return rows[0]?.id ?? "";
    };

    const openSession = async () => {
      const owner = await seedLearner();
      const thread = await persistence.threads.create({
        ownerId: owner,
        goal: "Understand derivatives",
        lang: "en",
      });
      return { owner, thread, session: await persistence.sessions.start(owner, thread.id) };
    };

    beforeAll(async () => {
      database = await startTestDatabase();
      persistence = createDbPersistence({
        driver: database.driver,
        clock: { now: () => new Date() },
        logger,
        newId: randomUUID,
        cipher,
      });
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await database.stop();
    }, SETUP_TIMEOUT);

    it(
      "serves the notebook catch-up batch size without exceeding the repository page cap",
      { timeout: TEST_TIMEOUT },
      async () => {
        const { owner } = await openSession();
        await expect(
          persistence.learnerEvents.listAfter(owner, null, CATCH_UP_BATCH),
        ).resolves.toBeDefined();
      },
    );

    it("persists a learning session end to end", { timeout: TEST_TIMEOUT }, async () => {
      const owner = await seedLearner();
      const thread = await persistence.threads.create({
        ownerId: owner,
        goal: "Understand derivatives",
        lang: "en",
      });
      expect(thread).toMatchObject({
        ownerId: owner,
        goal: "Understand derivatives",
        lang: "en",
        mode: "learn",
        state: "active",
      });
      const session = await persistence.sessions.start(owner, thread.id);
      expect(await persistence.threads.findById(owner, thread.id)).toMatchObject({ id: thread.id });
      expect((await persistence.threads.listByOwner(owner)).map((t) => t.id)).toContain(thread.id);

      const turnId = persistence.turnIds.next();
      await persistence.events.record({
        sessionId: session.id,
        id: turnId,
        type: "user.utterance",
        payload: { text: "hello" },
      });
      const first = await persistence.events.append(
        session.id,
        draft("interpretation.made", { title: "idea" }),
      );
      await persistence.events.append(session.id, draft("moment.created", { title: "Fig. 1" }));
      await persistence.events.append(session.id, draft("turn.completed", {}));
      expect(first.data).toMatchObject({ seq: 0, schemaVersion: "1" });

      const all = await persistence.events.after(session.id, -1, 100);
      expect(all.map((event) => event.data.seq)).toEqual([0, 1, 2]);
      expect(
        (await persistence.events.after(session.id, 1, 100)).map((event) => event.data.seq),
      ).toEqual([2]);
      expect(await persistence.events.after(session.id, -1, 2)).toHaveLength(2);

      const nodes = await createRepositories(database.app.db, { cipher }).graph.listNodes(
        owner,
        {},
      );
      expect(nodes.items.map((node) => node.kind)).toEqual(
        expect.arrayContaining(["interpretation", "moment"]),
      );
    });

    it("stores moments and pins under public ids", { timeout: TEST_TIMEOUT }, async () => {
      const { owner, thread, session } = await openSession();
      const turnId = persistence.turnIds.next();
      await persistence.events.record({
        sessionId: session.id,
        id: turnId,
        type: "user.utterance",
        payload: { text: "hello" },
      });
      const publicId = randomUUID();
      const moment = {
        id: publicId,
        threadId: thread.id,
        sessionId: session.id,
        turnId,
        parentMomentId: null,
        title: "f(x) = x^2",
        spec: { version: "1" },
        userParams: { x0: 0 },
        figNumber: 1,
      } as unknown as Moment;
      expect(await persistence.tutor.moments.nextFigNumber(thread.id)).toBe(1);
      await persistence.tutor.moments.put(moment);
      await persistence.tutor.moments.put(moment);
      expect(await persistence.tutor.moments.nextFigNumber(thread.id)).toBe(2);
      expect(await persistence.tutor.moments.get(publicId)).toMatchObject({
        id: publicId,
        title: "f(x) = x^2",
        figNumber: 1,
        pinnedName: null,
      });
      expect(await persistence.moments.findById(owner, publicId)).toMatchObject({
        id: publicId,
        turnId,
        figNumber: 1,
      });
      expect(await persistence.moments.listByThread(owner, thread.id)).toHaveLength(1);

      await persistence.events.record({
        sessionId: session.id,
        type: "moment.pin",
        payload: { momentId: publicId, pinnedName: "Mi curva" },
      });
      const pins = await persistence.pins.listByThread(owner, thread.id);
      expect(pins).toMatchObject([{ momentId: publicId, name: "Mi curva", threadId: thread.id }]);
      expect((await persistence.moments.findById(owner, publicId))?.pinnedName).toBe("Mi curva");
      expect(
        await createRepositories(database.app.db, { cipher }).pins.listOpenByThread(
          owner,
          thread.id,
        ),
      ).toHaveLength(1);

      expect(await persistence.tutor.graph.excerpt(thread.id)).toMatchObject({
        frontier: [],
        stuck: null,
      });
      expect(await persistence.consents.latest(owner)).toEqual([]);
    });

    it("resumes seq after a restart", { timeout: TEST_TIMEOUT }, async () => {
      const { owner, session } = await openSession();
      await persistence.events.append(session.id, draft("turn.completed", {}));
      const restarted = createDbPersistence({
        driver: database.driver,
        clock: { now: () => new Date() },
        logger,
        newId: randomUUID,
        cipher,
      });
      await restarted.sessions.findById(owner, session.id);
      const next = await restarted.events.append(session.id, draft("turn.completed", {}));
      expect(next.data).toMatchObject({ seq: 1 });
    });

    it(
      "resumes the engine position of a thread after a restart",
      { timeout: TEST_TIMEOUT },
      async () => {
        const owner = await seedLearner();
        const thread = await persistence.threads.create({
          ownerId: owner,
          goal: "Understand derivatives",
          lang: "en",
        });
        const turn = {
          kind: "turn" as const,
          turnId: "turn-1",
          learnerText: "hi",
          tutorText: "hello",
          move: "none" as const,
          hasResponse: true,
          pendingQuestion: false,
          ladderRung: 0,
          stuckCounter: 0,
          clarified: false,
          engine: { state: "aporia" as const, turnsInState: 3, exitStep: 1 },
        };
        await persistence.tutor.context.record(thread.id, turn);

        const restarted = createDbPersistence({
          driver: database.driver,
          clock: { now: () => new Date() },
          logger,
          newId: randomUUID,
          cipher,
        });
        await restarted.threads.findById(owner, thread.id);
        expect((await restarted.tutor.context.load(thread.id)).engine).toEqual(turn.engine);
      },
    );

    it(
      "hides sessions, threads and moments from other learners",
      { timeout: TEST_TIMEOUT },
      async () => {
        const owner = await seedLearner();
        const stranger = await seedLearner();
        const thread = await persistence.threads.create({
          ownerId: owner,
          goal: "private",
          lang: "en",
        });
        const session = await persistence.sessions.start(owner, thread.id);

        expect(await persistence.threads.findById(stranger, thread.id)).toBeUndefined();
        expect(await persistence.sessions.findById(stranger, session.id)).toBeUndefined();
        expect(await persistence.threads.listByOwner(stranger)).toEqual([]);
        expect(await persistence.moments.findById(stranger, randomUUID())).toBeUndefined();
      },
    );

    it(
      "renames, archives and ends threads and sessions through the ports",
      { timeout: TEST_TIMEOUT },
      async () => {
        const { owner, thread, session } = await openSession();
        const renamed = await persistence.threads.rename(owner, thread.id, "Límites");
        expect(renamed).toMatchObject({
          id: thread.id,
          title: "Límites",
          goal: "Understand derivatives",
        });
        expect(renamed.updatedAt.getTime()).toBeGreaterThanOrEqual(thread.updatedAt.getTime());

        const archived = await persistence.threads.archive(owner, thread.id);
        expect(archived).toMatchObject({ id: thread.id, state: "archived" });
        expect(await persistence.threads.listByOwner(owner)).toEqual([]);
        expect(await persistence.threads.findById(owner, thread.id)).toMatchObject({
          state: "archived",
        });

        expect(await persistence.sessions.listByThread(owner, thread.id)).toMatchObject([
          { id: session.id, endedAt: null },
        ]);
        const ended = await persistence.sessions.end(owner, session.id);
        expect(ended.endedAt).toBeInstanceOf(Date);
        await expect(persistence.sessions.end(owner, session.id)).rejects.toThrow(
          "session has already ended",
        );
      },
    );

    it("rejects ports whose owner is unknown", async () => {
      await expect(
        persistence.events.append(randomUUID(), draft("turn.completed", {})),
      ).rejects.toThrow(/Unknown session/);
      await expect(persistence.tutor.graph.excerpt(randomUUID())).rejects.toThrow(/Unknown thread/);
    });
  },
);
