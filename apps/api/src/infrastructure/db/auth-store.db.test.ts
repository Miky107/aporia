/* eslint-disable max-lines-per-function -- one container-backed suite; the cases share its setup */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthStore } from "../../ports/auth-store.js";
import { createAuthStore } from "./auth-store.js";
import {
  authFixtures,
  LATER,
  NOW,
  passwordFor,
  SETUP_TIMEOUT,
  TEST_TIMEOUT,
  TENANT_ID,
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
    const { createUser, rowCounts } = authFixtures(suite);

    beforeAll(async () => {
      database = await startTestDatabase();
      store = createAuthStore(database.app.db);
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await database.stop();
    }, SETUP_TIMEOUT);

    it(
      "enforces a case-insensitive unique email and returns undefined on a duplicate",
      { timeout: TEST_TIMEOUT },
      async () => {
        const ana = await createUser("ana@example.com");
        const duplicateId = randomUUID();
        const duplicate = await store.createAccount({
          id: duplicateId,
          email: "Ana@Example.com",
          displayName: null,
          password: passwordFor(duplicateId),
          emailVerified: false,
          now: NOW,
        });
        expect(duplicate).toBeUndefined();
        expect(await rowCounts(duplicateId)).toMatchObject({ users: 0, passwords: 0 });
        expect(await store.findAccountByEmail("ANA@example.com")).toMatchObject({
          id: ana.id,
          email: "ana@example.com",
        });
        expect(await store.findAccountByEmail("nobody@example.com")).toBeUndefined();
      },
    );

    it(
      "creates an account with a password and round-trips the credential",
      { timeout: TEST_TIMEOUT },
      async () => {
        const id = randomUUID();
        const created = await store.createAccount({
          id,
          email: "beto@example.com",
          displayName: "Beto",
          password: passwordFor(id),
          emailVerified: false,
          now: NOW,
        });
        expect(created).toMatchObject({
          id,
          emailVerified: false,
          displayName: "Beto",
          tenantId: TENANT_ID,
        });
        expect(await store.findPassword(id)).toEqual(passwordFor(id));

        await store.setPassword(id, { ...passwordFor(id), hash: "$argon2id$rotated" }, LATER);
        expect((await store.findPassword(id))?.hash).toBe("$argon2id$rotated");

        await store.markEmailVerified(id, LATER);
        expect(await store.findAccountById(id)).toMatchObject({ id, emailVerified: true });
      },
    );

    it(
      "creates an OAuth account without a password and links the provider subject idempotently",
      { timeout: TEST_TIMEOUT },
      async () => {
        const id = randomUUID();
        const account = await store.createAccount({
          id,
          email: "lea@example.com",
          displayName: null,
          password: null,
          emailVerified: true,
          now: NOW,
        });
        expect(account).toMatchObject({ id, emailVerified: true });
        expect(await store.findPassword(id)).toBeUndefined();

        const link = {
          userId: id,
          provider: "google" as const,
          subject: "g-123",
          email: "lea@example.com",
          now: NOW,
        };
        await store.linkOAuthIdentity(link);
        await store.linkOAuthIdentity(link);
        expect(await rowCounts(id)).toMatchObject({ oauth: 1 });
        expect(await store.findAccountByOAuthSubject("google", "g-123")).toMatchObject({ id });
        expect(await store.findAccountByOAuthSubject("github", "g-123")).toBeUndefined();
      },
    );

    it(
      "rejects a token hash that is not 32 bytes and an unknown OAuth provider",
      { timeout: TEST_TIMEOUT },
      async () => {
        const user = await createUser("lupe@example.com");
        await expect(
          database.admin
            .sql`INSERT INTO auth.sessions (user_id, token_hash, last_seen_at, idle_expires_at, absolute_expires_at)
        VALUES (${user.id}, ${Buffer.alloc(31)}::bytea, now(), now(), now())`,
        ).rejects.toThrow(/auth_sessions_token_hash_length/);
        await expect(
          database.admin.sql`INSERT INTO auth.oauth_identities (user_id, provider, subject, email)
        VALUES (${user.id}, 'facebook', 'fb-1', 'lupe@example.com')`,
        ).rejects.toThrow(/auth_oauth_identities_provider_check/);
      },
    );
  },
);
