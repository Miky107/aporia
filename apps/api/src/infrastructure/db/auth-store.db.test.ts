/* eslint-disable max-lines-per-function -- one container-backed suite; the cases share its setup */
import { createHash, randomUUID } from "node:crypto";
import {
  authOneTimeTokens,
  authPasswordCredentials,
  authPersonalAccessTokens,
  authSessions,
  authUsers,
  authOauthIdentities,
  createRepositories,
} from "@aporia/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestFieldCipher } from "./testing/cipher.js";
import type { AuthStore, PasswordRecord } from "../../ports/auth-store.js";
import { createAuthStore } from "./auth-store.js";
import {
  isDockerAvailable,
  SKIP_REASON,
  startTestDatabase,
  type TestDatabase,
} from "./testing/postgres.js";

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-10-20T12:00:00.000Z");
const LATER = new Date(NOW.getTime() + 60_000);
const TENANT_ID = "00000000-0000-4000-8000-000000000001";

const hash = (seed: string): Uint8Array => createHash("sha256").update(seed).digest();
const after = (ms: number): Date => new Date(NOW.getTime() + ms);

const passwordFor = (userId: string): PasswordRecord => ({
  userId,
  algorithm: "argon2id",
  params: { m: 19456, t: 2, p: 1 },
  hash: `$argon2id$v=19$m=19456,t=2,p=1$${userId}$stub`,
});

describe.skipIf(!isDockerAvailable())(
  `auth store (PostgreSQL) ${isDockerAvailable() ? "" : `[${SKIP_REASON}]`}`,
  () => {
    let database: TestDatabase;
    let store: AuthStore;

    const createUser = async (
      email: string,
      options: { verified?: boolean; password?: boolean } = {},
    ) => {
      const id = randomUUID();
      const account = await store.createAccount({
        id,
        email,
        displayName: null,
        password: options.password === false ? null : passwordFor(id),
        emailVerified: options.verified ?? false,
        now: NOW,
      });
      if (account === undefined) throw new Error(`createAccount rejected ${email}`);
      return account;
    };

    const createSession = async (
      userId: string,
      idleMs = 14 * DAY_MS,
      absoluteMs = 60 * DAY_MS,
    ): Promise<string> => {
      const id = randomUUID();
      await store.createSession({
        id,
        userId,
        tokenHash: hash(`session:${id}`),
        userAgentHash: null,
        ipHash: null,
        now: NOW,
        idleExpiresAt: after(idleMs),
        absoluteExpiresAt: after(absoluteMs),
      });
      return id;
    };

    const createPersonalToken = (
      userId: string,
      label: string,
      scopes: ("read" | "write")[] = ["read"],
    ) =>
      store.createPersonalToken({
        id: randomUUID(),
        userId,
        name: label,
        scopes,
        tokenHash: hash(`pat:${label}:${userId}`),
        now: NOW,
        expiresAt: after(90 * DAY_MS),
      });

    // Row counts as the superuser sees them (bypasses RLS), for asserting what the store actually wrote.
    const rowCounts = async (userId: string) => ({
      users: (await database.admin.db.select().from(authUsers).where(eq(authUsers.id, userId)))
        .length,
      passwords: (
        await database.admin.db
          .select()
          .from(authPasswordCredentials)
          .where(eq(authPasswordCredentials.userId, userId))
      ).length,
      oauth: (
        await database.admin.db
          .select()
          .from(authOauthIdentities)
          .where(eq(authOauthIdentities.userId, userId))
      ).length,
      sessions: (
        await database.admin.db.select().from(authSessions).where(eq(authSessions.userId, userId))
      ).length,
      oneTime: (
        await database.admin.db
          .select()
          .from(authOneTimeTokens)
          .where(eq(authOneTimeTokens.userId, userId))
      ).length,
      tokens: (
        await database.admin.db
          .select()
          .from(authPersonalAccessTokens)
          .where(eq(authPersonalAccessTokens.userId, userId))
      ).length,
    });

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
      "consumes one-time tokens once, by purpose and before expiry, and replaces older unused ones",
      { timeout: TEST_TIMEOUT },
      async () => {
        const user = await createUser("carla@example.com");
        const issue = (seed: string, purpose: "verify_email" | "reset_password", expiresAt: Date) =>
          store.issueOneTimeToken({
            id: randomUUID(),
            userId: user.id,
            purpose,
            tokenHash: hash(seed),
            now: NOW,
            expiresAt,
          });

        await issue("verify-1", "verify_email", after(3600_000));
        expect(
          await store.consumeOneTimeToken(hash("verify-1"), "reset_password", NOW),
        ).toBeUndefined();
        expect(await store.consumeOneTimeToken(hash("verify-1"), "verify_email", NOW)).toBe(
          user.id,
        );
        expect(
          await store.consumeOneTimeToken(hash("verify-1"), "verify_email", NOW),
        ).toBeUndefined();

        await issue("expired-1", "reset_password", after(3600_000));
        expect(
          await store.consumeOneTimeToken(hash("expired-1"), "reset_password", after(7200_000)),
        ).toBeUndefined();

        await issue("old-1", "verify_email", after(3600_000));
        await issue("new-1", "verify_email", after(3600_000));
        expect(await store.consumeOneTimeToken(hash("old-1"), "verify_email", NOW)).toBeUndefined();
        expect(await store.consumeOneTimeToken(hash("new-1"), "verify_email", NOW)).toBe(user.id);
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

    it(
      "issues, resolves, touches and revokes personal access tokens within their account",
      { timeout: TEST_TIMEOUT },
      async () => {
        const owner = await createUser("gina@example.com");
        const stranger = await createUser("hugo@example.com");
        const token = await createPersonalToken(owner.id, "laptop", ["read"]);
        expect(token).toMatchObject({
          name: "laptop",
          scopes: ["read"],
          lastUsedAt: null,
          revokedAt: null,
        });
        expect(await store.resolvePersonalToken(hash(`pat:laptop:${owner.id}`))).toMatchObject({
          id: token.id,
          userId: owner.id,
        });

        await store.touchPersonalToken(token.id, LATER);
        expect((await store.listPersonalTokens(owner.id))[0]).toMatchObject({
          id: token.id,
          lastUsedAt: LATER,
        });

        expect(await store.revokePersonalToken(stranger.id, token.id, LATER)).toBe(false);
        expect(await store.revokePersonalToken(owner.id, token.id, LATER)).toBe(true);
        expect(await store.resolvePersonalToken(hash(`pat:laptop:${owner.id}`))).toMatchObject({
          revokedAt: LATER,
        });

        await createPersonalToken(owner.id, "ci", ["read", "write"]);
        await store.revokePersonalTokens(owner.id, LATER);
        const tokens = await store.listPersonalTokens(owner.id);
        expect(tokens).toHaveLength(2);
        expect(tokens.every((row) => row.revokedAt !== null)).toBe(true);
      },
    );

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
