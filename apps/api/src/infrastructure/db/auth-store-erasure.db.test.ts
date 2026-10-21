/* eslint-disable max-lines-per-function -- one container-backed suite; the cases share its setup */
import { randomUUID } from "node:crypto";
import { createRepositories } from "@aporia/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthStore } from "../../ports/auth-store.js";
import { createAuthStore } from "./auth-store.js";
import { createTestFieldCipher } from "./testing/cipher.js";
import {
  after,
  authFixtures,
  hash,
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
    const { createUser, createSession, createPersonalToken, rowCounts } = authFixtures(suite);

    beforeAll(async () => {
      database = await startTestDatabase();
      store = createAuthStore(database.app.db);
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await database.stop();
    }, SETUP_TIMEOUT);

    it(
      "erases every auth row of one account and leaves other accounts untouched",
      { timeout: TEST_TIMEOUT },
      async () => {
        const victim = await createUser("ivan@example.com", { verified: true });
        const survivor = await createUser("julia@example.com");
        await createSession(victim.id);
        await createSession(victim.id);
        await createPersonalToken(victim.id, "old");
        await store.issueOneTimeToken({
          id: randomUUID(),
          userId: victim.id,
          purpose: "reset_password",
          tokenHash: hash("erase-me"),
          now: NOW,
          expiresAt: after(3600_000),
        });
        await store.linkOAuthIdentity({
          userId: victim.id,
          provider: "github",
          subject: "gh-1",
          email: "ivan@example.com",
          now: NOW,
        });
        await createSession(survivor.id);

        await store.eraseAccount(victim.id);
        expect(await rowCounts(victim.id)).toEqual({
          users: 0,
          passwords: 0,
          oauth: 0,
          sessions: 0,
          oneTime: 0,
          tokens: 0,
        });
        expect(await store.findAccountById(victim.id)).toBeUndefined();
        expect(await rowCounts(survivor.id)).toMatchObject({ users: 1, passwords: 1, sessions: 1 });
      },
    );

    it(
      "reports per-table erasure counts from the erasure repository",
      { timeout: TEST_TIMEOUT },
      async () => {
        const victim = await createUser("kara@example.com", { verified: true });
        await createSession(victim.id);
        await createSession(victim.id);
        await createPersonalToken(victim.id, "one");
        await store.issueOneTimeToken({
          id: randomUUID(),
          userId: victim.id,
          purpose: "verify_email",
          tokenHash: hash("kara-verify"),
          now: NOW,
          expiresAt: after(3600_000),
        });
        await store.linkOAuthIdentity({
          userId: victim.id,
          provider: "google",
          subject: "g-kara",
          email: "kara@example.com",
          now: NOW,
        });

        const report = await createRepositories(database.app.db, {
          cipher: createTestFieldCipher(),
        }).erasure.eraseAuthAccount(victim.id);
        expect(report).toEqual({
          sessions: 2,
          personalTokens: 1,
          oneTimeTokens: 1,
          oauthIdentities: 1,
          credentials: 1,
          account: 1,
        });
        expect(await rowCounts(victim.id)).toEqual({
          users: 0,
          passwords: 0,
          oauth: 0,
          sessions: 0,
          oneTime: 0,
          tokens: 0,
        });
      },
    );
  },
);
