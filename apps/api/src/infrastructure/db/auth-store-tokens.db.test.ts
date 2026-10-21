/* eslint-disable max-lines-per-function -- one container-backed suite; the cases share its setup */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthStore } from "../../ports/auth-store.js";
import { createAuthStore } from "./auth-store.js";
import {
  after,
  authFixtures,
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
    const { createUser, createPersonalToken } = authFixtures(suite);

    beforeAll(async () => {
      database = await startTestDatabase();
      store = createAuthStore(database.app.db);
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await database.stop();
    }, SETUP_TIMEOUT);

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
  },
);
