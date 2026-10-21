/* eslint-disable max-lines-per-function -- one container-backed suite; the cases share its setup */
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authSessions } from "@aporia/db";
import type { AuthStore } from "../../ports/auth-store.js";
import { createAuthStore } from "./auth-store.js";
import {
  after,
  authFixtures,
  DAY_MS,
  hash,
  LATER,
  NOW,
  SETUP_TIMEOUT,
  TEST_TIMEOUT,
} from "./auth-store.harness.js";
import {
  isDockerAvailable,
  SKIP_REASON,
  startTestDatabase,
  type TestDatabase,
} from "./testing/postgres.js";

describe.skipIf(!isDockerAvailable())(
  `auth store (PostgreSQL) ${isDockerAvailable() ? "" : `[${SKIP_REASON}]`}`,
  () => {
    let database: TestDatabase;
    let store: AuthStore;
    const suite = () => ({ database, store });
    const { createUser, createSession } = authFixtures(suite);

    beforeAll(async () => {
      database = await startTestDatabase();
      store = createAuthStore(database.app.db);
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await database.stop();
    }, SETUP_TIMEOUT);

    it(
      "keeps sessions invisible to other accounts under row-level security",
      { timeout: TEST_TIMEOUT },
      async () => {
        const alice = await createUser("alice@example.com");
        const bob = await createUser("bob@example.com");
        const aliceSession = await createSession(alice.id);
        const bobSession = await createSession(bob.id);

        const seenByAlice = await database.app.db.transaction(async (tx) => {
          await tx.execute(sql`SELECT set_config('app.user_id', ${alice.id}, true)`);
          return tx.select().from(authSessions);
        });
        expect(seenByAlice.map((row) => row.id)).toEqual([aliceSession]);

        const unscoped = await database.app.db.select().from(authSessions);
        expect(unscoped).toHaveLength(0);

        expect((await store.listSessions(bob.id, NOW)).map((session) => session.id)).toEqual([
          bobSession,
        ]);
        await store.revokeSession(alice.id, bobSession, LATER);
        expect((await store.listSessions(bob.id, NOW)).map((session) => session.id)).toEqual([
          bobSession,
        ]);
      },
    );

    it(
      "resolves sessions by hash without a scope and keeps revoked rows for the caller to reject",
      { timeout: TEST_TIMEOUT },
      async () => {
        const user = await createUser("dana@example.com");
        const id = await createSession(user.id);
        expect(await store.resolveSession(hash(`session:${id}`))).toMatchObject({
          id,
          userId: user.id,
          revokedAt: null,
        });
        expect(await store.resolveSession(hash("unknown"))).toBeUndefined();

        await store.revokeSession(user.id, id, LATER);
        expect(await store.resolveSession(hash(`session:${id}`))).toMatchObject({
          id,
          revokedAt: LATER,
        });
      },
    );

    it(
      "revokes every other session, or all of them, and lists only active sessions",
      { timeout: TEST_TIMEOUT },
      async () => {
        const user = await createUser("elena@example.com");
        const keep = await createSession(user.id);
        const other = await createSession(user.id);
        const expired = await createSession(user.id, -1, 60 * DAY_MS);
        expect((await store.listSessions(user.id, NOW)).map((session) => session.id)).toEqual(
          expect.arrayContaining([keep, other]),
        );
        expect((await store.listSessions(user.id, NOW)).map((session) => session.id)).not.toContain(
          expired,
        );

        await store.revokeSessions(user.id, LATER, keep);
        expect((await store.listSessions(user.id, NOW)).map((session) => session.id)).toEqual([
          keep,
        ]);

        await store.revokeSessions(user.id, LATER);
        expect(await store.listSessions(user.id, NOW)).toEqual([]);
      },
    );

    it(
      "touches sessions, caps the idle expiry at the absolute expiry and skips revoked sessions",
      { timeout: TEST_TIMEOUT },
      async () => {
        const user = await createUser("fede@example.com");
        const id = await createSession(user.id, 14 * DAY_MS, 20 * DAY_MS);
        const revoked = await createSession(user.id);
        await store.revokeSession(user.id, revoked, NOW);

        await store.touchSessions([]);
        await store.touchSessions([
          { sessionId: id, lastSeenAt: after(3 * DAY_MS), idleExpiresAt: after(17 * DAY_MS) },
          { sessionId: revoked, lastSeenAt: after(5 * DAY_MS), idleExpiresAt: after(19 * DAY_MS) },
        ]);
        expect(await store.resolveSession(hash(`session:${id}`))).toMatchObject({
          lastSeenAt: after(3 * DAY_MS),
          idleExpiresAt: after(17 * DAY_MS),
        });
        expect(await store.resolveSession(hash(`session:${revoked}`))).toMatchObject({
          lastSeenAt: NOW,
        });

        await store.touchSessions([
          { sessionId: id, lastSeenAt: after(4 * DAY_MS), idleExpiresAt: after(90 * DAY_MS) },
        ]);
        expect(await store.resolveSession(hash(`session:${id}`))).toMatchObject({
          idleExpiresAt: after(20 * DAY_MS),
        });
      },
    );
  },
);
