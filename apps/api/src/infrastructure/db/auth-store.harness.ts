import { createHash, randomUUID } from "node:crypto";
import {
  authOauthIdentities,
  authOneTimeTokens,
  authPasswordCredentials,
  authPersonalAccessTokens,
  authSessions,
  authUsers,
} from "@aporia/db";
import { eq } from "drizzle-orm";
import type { AuthStore, PasswordRecord } from "../../ports/auth-store.js";
import type { TestDatabase } from "./testing/postgres.js";

export const SETUP_TIMEOUT = 180_000;
export const TEST_TIMEOUT = 60_000;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const NOW = new Date("2026-10-20T12:00:00.000Z");
export const LATER = new Date(NOW.getTime() + 60_000);
export const TENANT_ID = "00000000-0000-4000-8000-000000000001";

export const hash = (seed: string): Uint8Array => createHash("sha256").update(seed).digest();
export const after = (ms: number): Date => new Date(NOW.getTime() + ms);

export const passwordFor = (userId: string): PasswordRecord => ({
  userId,
  algorithm: "argon2id",
  params: { m: 19456, t: 2, p: 1 },
  hash: `$argon2id$v=19$m=19456,t=2,p=1$${userId}$stub`,
});

/** The live suite. Read through a getter because `beforeAll` assigns both fields after the describe callback runs. */
export interface AuthSuite {
  readonly database: TestDatabase;
  readonly store: AuthStore;
}

export type SuiteRef = () => AuthSuite;

export type AccountFixtures = ReturnType<typeof accountFixtures>;
export type SessionFixtures = ReturnType<typeof sessionFixtures>;

/** Fixtures for one suite. Every helper reads the suite at call time, so it sees the database that `beforeAll` started. */
export function authFixtures(suite: SuiteRef): AccountFixtures & SessionFixtures {
  return { ...accountFixtures(suite), ...sessionFixtures(suite) };
}

function accountFixtures(suite: SuiteRef) {
  const createUser = async (
    email: string,
    options: { verified?: boolean; password?: boolean } = {},
  ) => {
    const { store } = suite();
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

  // Row counts as the superuser sees them (bypasses RLS), for asserting what the store actually wrote.
  const rowCounts = async (userId: string) => {
    const { database } = suite();
    return {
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
    };
  };

  return { createUser, rowCounts };
}

function sessionFixtures(suite: SuiteRef) {
  const createSession = async (
    userId: string,
    idleMs = 14 * DAY_MS,
    absoluteMs = 60 * DAY_MS,
  ): Promise<string> => {
    const { store } = suite();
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
  ) => {
    const { store } = suite();
    return store.createPersonalToken({
      id: randomUUID(),
      userId,
      name: label,
      scopes,
      tokenHash: hash(`pat:${label}:${userId}`),
      now: NOW,
      expiresAt: after(90 * DAY_MS),
    });
  };

  return { createSession, createPersonalToken };
}
