import { and, desc, eq, gt, isNull, ne, sql } from "drizzle-orm";
import {
  authOauthIdentities,
  authOneTimeTokens,
  authPasswordCredentials,
  authPersonalAccessTokens,
  authSessions,
  authUsers,
  eraseAuthAccountRows,
  learners,
  type AporiaDb,
} from "@aporia/db";
import type {
  AccountRecord,
  AuthStore,
  NewPersonalToken,
  NewSession,
  OAuthProviderName,
  OneTimePurpose,
  PasswordRecord,
  PersonalTokenRecord,
  SessionRecord,
} from "../../ports/auth-store.js";

// Adapter over the auth.* tables (ADR-037). Pre-authentication lookups go through SECURITY DEFINER functions
// (migration 0007) because no account is known yet. Every other method runs in a transaction that sets app.user_id,
// so row-level security confines it to the account.

type AuthTx = Parameters<Parameters<AporiaDb["transaction"]>[0]>[0];

// Typed selects return timestamptz as Date; db.execute returns it as PostgreSQL text. The mappers accept both.
type Stamp = Date | string;
type AccountRow = Pick<
  typeof authUsers.$inferSelect,
  "id" | "email" | "displayName" | "tenantId"
> & {
  verifiedAt: Stamp | null;
  createdAt: Stamp;
};
type SessionRow = Pick<typeof authSessions.$inferSelect, "id" | "userId"> & {
  createdAt: Stamp;
  lastSeenAt: Stamp;
  idleExpiresAt: Stamp;
  absoluteExpiresAt: Stamp;
  revokedAt: Stamp | null;
};
type TokenRow = Pick<
  typeof authPersonalAccessTokens.$inferSelect,
  "id" | "userId" | "name" | "scopes"
> & {
  createdAt: Stamp;
  lastUsedAt: Stamp | null;
  expiresAt: Stamp;
  revokedAt: Stamp | null;
};

// Definer functions return raw table rows; these aliases give the camelCase keys the row types above expect.
const accountColumns = sql`id, email, verified_at AS "verifiedAt", display_name AS "displayName", tenant_id AS "tenantId", created_at AS "createdAt"`;
const sessionColumns = sql`id, user_id AS "userId", created_at AS "createdAt", last_seen_at AS "lastSeenAt", idle_expires_at AS "idleExpiresAt", absolute_expires_at AS "absoluteExpiresAt", revoked_at AS "revokedAt"`;
const tokenColumns = sql`id, user_id AS "userId", name, scopes, created_at AS "createdAt", last_used_at AS "lastUsedAt", expires_at AS "expiresAt", revoked_at AS "revokedAt"`;

// db.execute yields PostgreSQL text such as "2026-10-20 12:01:00.5+00"; ISO 8601 with an offset parses everywhere.
function toDate(value: Stamp): Date {
  if (value instanceof Date) return value;
  return new Date(value.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"));
}

function toDateOrNull(value: Stamp | null): Date | null {
  return value === null ? null : toDate(value);
}

function toAccount(row: AccountRow): AccountRecord {
  return {
    id: row.id,
    email: row.email,
    emailVerified: row.verifiedAt !== null,
    displayName: row.displayName,
    tenantId: row.tenantId,
    createdAt: toDate(row.createdAt),
  };
}

function toPassword(row: typeof authPasswordCredentials.$inferSelect): PasswordRecord {
  // The table's CHECK constraint pins the algorithm to argon2id.
  return { userId: row.userId, algorithm: "argon2id", params: row.params, hash: row.hash };
}

function toSession(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    userId: row.userId,
    createdAt: toDate(row.createdAt),
    lastSeenAt: toDate(row.lastSeenAt),
    idleExpiresAt: toDate(row.idleExpiresAt),
    absoluteExpiresAt: toDate(row.absoluteExpiresAt),
    revokedAt: toDateOrNull(row.revokedAt),
  };
}

function toToken(row: TokenRow): PersonalTokenRecord {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    scopes: row.scopes,
    createdAt: toDate(row.createdAt),
    lastUsedAt: toDateOrNull(row.lastUsedAt),
    expiresAt: toDate(row.expiresAt),
    revokedAt: toDateOrNull(row.revokedAt),
  };
}

function first<R, T>(rows: readonly R[], map: (row: R) => T): T | undefined {
  const row = rows[0];
  return row === undefined ? undefined : map(row);
}

function required<R>(rows: readonly R[]): R {
  const row = rows[0];
  if (row === undefined) throw new Error("expected a row from INSERT ... RETURNING");
  return row;
}

// set_config(..., true) is transaction-local, so the setting never leaks to pooled connections.
function scoped<T>(db: AporiaDb, userId: string, work: (tx: AuthTx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.user_id', ${userId}, true)`);
    return work(tx);
  });
}

function passwordValues(
  userId: string,
  password: PasswordRecord,
  now: Date,
): typeof authPasswordCredentials.$inferInsert {
  return {
    userId,
    algorithm: password.algorithm,
    params: password.params,
    hash: password.hash,
    updatedAt: now,
  };
}

// Pre-authentication lookups (definer functions).

async function findAccountByEmail(db: AporiaDb, email: string): Promise<AccountRecord | undefined> {
  const rows = await db.execute<AccountRow>(
    sql`SELECT ${accountColumns} FROM auth.find_account_by_email(${email}::citext)`,
  );
  return first(rows, toAccount);
}

async function findAccountByOAuthSubject(
  db: AporiaDb,
  provider: OAuthProviderName,
  subject: string,
): Promise<AccountRecord | undefined> {
  const rows = await db.execute<AccountRow>(
    sql`SELECT ${accountColumns} FROM auth.find_account_by_oauth_subject(${provider}::text, ${subject}::text)`,
  );
  return first(rows, toAccount);
}

async function resolveSession(
  db: AporiaDb,
  tokenHash: Uint8Array,
): Promise<SessionRecord | undefined> {
  const rows = await db.execute<SessionRow>(
    sql`SELECT ${sessionColumns} FROM auth.resolve_session(${tokenHash}::bytea)`,
  );
  return first(rows, toSession);
}

async function resolvePersonalToken(
  db: AporiaDb,
  tokenHash: Uint8Array,
): Promise<PersonalTokenRecord | undefined> {
  const rows = await db.execute<TokenRow>(
    sql`SELECT ${tokenColumns} FROM auth.resolve_personal_token(${tokenHash}::bytea)`,
  );
  return first(rows, toToken);
}

async function consumeOneTimeToken(
  db: AporiaDb,
  tokenHash: Uint8Array,
  purpose: OneTimePurpose,
  now: Date,
): Promise<string | undefined> {
  const rows = await db.execute<{ userId: string }>(
    sql`SELECT auth.consume_one_time_token(${tokenHash}::bytea, ${purpose}::text, ${now.toISOString()}::timestamptz) AS "userId"`,
  );
  return first(rows, (row) => row.userId);
}

// Accounts and credentials.

async function findAccountById(db: AporiaDb, userId: string): Promise<AccountRecord | undefined> {
  const rows = await scoped(db, userId, async (tx) =>
    tx.select().from(authUsers).where(eq(authUsers.id, userId)).limit(1),
  );
  return first(rows, toAccount);
}

async function createAccount(
  db: AporiaDb,
  input: Parameters<AuthStore["createAccount"]>[0],
): Promise<AccountRecord | undefined> {
  // The scope is the new account itself, so the insert passes the users and credential policies.
  return scoped(db, input.id, async (tx) => {
    const rows = await tx
      .insert(authUsers)
      .values({
        id: input.id,
        email: input.email,
        displayName: input.displayName,
        verifiedAt: input.emailVerified ? input.now : null,
        createdAt: input.now,
        updatedAt: input.now,
      })
      .onConflictDoNothing()
      .returning();
    const account = first(rows, toAccount);
    if (account !== undefined) {
      // The API keys every learner row by the account id (the owner id it passes to the repositories), so the learner
      // is provisioned with that id. Without it the first thread insert fails its foreign key.
      await tx.insert(learners).values({ id: input.id, userId: input.id }).onConflictDoNothing();
    }
    if (account !== undefined && input.password !== null) {
      await tx
        .insert(authPasswordCredentials)
        .values(passwordValues(input.id, input.password, input.now));
    }
    return account;
  });
}

async function markEmailVerified(db: AporiaDb, userId: string, now: Date): Promise<void> {
  await scoped(db, userId, async (tx) => {
    await tx
      .update(authUsers)
      .set({ verifiedAt: now, updatedAt: now })
      .where(eq(authUsers.id, userId));
  });
}

async function findPassword(db: AporiaDb, userId: string): Promise<PasswordRecord | undefined> {
  const rows = await scoped(db, userId, async (tx) =>
    tx
      .select()
      .from(authPasswordCredentials)
      .where(eq(authPasswordCredentials.userId, userId))
      .limit(1),
  );
  return first(rows, toPassword);
}

async function setPassword(
  db: AporiaDb,
  userId: string,
  password: PasswordRecord,
  now: Date,
): Promise<void> {
  await scoped(db, userId, async (tx) => {
    await tx
      .insert(authPasswordCredentials)
      .values(passwordValues(userId, password, now))
      .onConflictDoUpdate({
        target: authPasswordCredentials.userId,
        set: {
          algorithm: password.algorithm,
          params: password.params,
          hash: password.hash,
          updatedAt: now,
        },
      });
  });
}

async function linkOAuthIdentity(
  db: AporiaDb,
  input: Parameters<AuthStore["linkOAuthIdentity"]>[0],
): Promise<void> {
  await scoped(db, input.userId, async (tx) => {
    await tx
      .insert(authOauthIdentities)
      .values({
        userId: input.userId,
        provider: input.provider,
        subject: input.subject,
        email: input.email,
        createdAt: input.now,
      })
      .onConflictDoNothing({ target: [authOauthIdentities.provider, authOauthIdentities.subject] });
  });
}

// One-time tokens.

async function issueOneTimeToken(
  db: AporiaDb,
  input: Parameters<AuthStore["issueOneTimeToken"]>[0],
): Promise<void> {
  await scoped(db, input.userId, async (tx) => {
    await tx
      .delete(authOneTimeTokens)
      .where(
        and(
          eq(authOneTimeTokens.userId, input.userId),
          eq(authOneTimeTokens.purpose, input.purpose),
          isNull(authOneTimeTokens.consumedAt),
        ),
      );
    await tx.insert(authOneTimeTokens).values({
      id: input.id,
      userId: input.userId,
      purpose: input.purpose,
      tokenHash: input.tokenHash,
      createdAt: input.now,
      expiresAt: input.expiresAt,
    });
  });
}

// Browser sessions.

async function createSession(db: AporiaDb, session: NewSession): Promise<void> {
  await scoped(db, session.userId, async (tx) => {
    await tx.insert(authSessions).values({
      id: session.id,
      userId: session.userId,
      tokenHash: session.tokenHash,
      userAgentHash: session.userAgentHash,
      ipHash: session.ipHash,
      createdAt: session.now,
      lastSeenAt: session.now,
      idleExpiresAt: session.idleExpiresAt,
      absoluteExpiresAt: session.absoluteExpiresAt,
    });
  });
}

async function listSessions(
  db: AporiaDb,
  userId: string,
  now: Date,
): Promise<readonly SessionRecord[]> {
  const rows = await scoped(db, userId, async (tx) =>
    tx
      .select()
      .from(authSessions)
      .where(
        and(
          eq(authSessions.userId, userId),
          isNull(authSessions.revokedAt),
          gt(authSessions.idleExpiresAt, now),
          gt(authSessions.absoluteExpiresAt, now),
        ),
      )
      .orderBy(desc(authSessions.lastSeenAt)),
  );
  return rows.map(toSession);
}

// The touch input carries no account id, so the write goes through auth.touch_sessions (definer). It only changes
// active sessions and never extends the idle expiry past the absolute expiry.
async function touchSessions(
  db: AporiaDb,
  touches: Parameters<AuthStore["touchSessions"]>[0],
): Promise<void> {
  if (touches.length === 0) return;
  const payload = JSON.stringify(
    touches.map((touch) => ({
      session_id: touch.sessionId,
      last_seen_at: touch.lastSeenAt.toISOString(),
      idle_expires_at: touch.idleExpiresAt.toISOString(),
    })),
  );
  await db.execute(sql`SELECT auth.touch_sessions(${payload}::jsonb)`);
}

async function revokeSession(
  db: AporiaDb,
  userId: string,
  sessionId: string,
  now: Date,
): Promise<void> {
  await scoped(db, userId, async (tx) => {
    await tx
      .update(authSessions)
      .set({ revokedAt: now })
      .where(
        and(
          eq(authSessions.id, sessionId),
          eq(authSessions.userId, userId),
          isNull(authSessions.revokedAt),
        ),
      );
  });
}

async function revokeSessions(
  db: AporiaDb,
  userId: string,
  now: Date,
  keepSessionId?: string,
): Promise<void> {
  await scoped(db, userId, async (tx) => {
    await tx
      .update(authSessions)
      .set({ revokedAt: now })
      .where(
        and(
          eq(authSessions.userId, userId),
          isNull(authSessions.revokedAt),
          keepSessionId === undefined ? undefined : ne(authSessions.id, keepSessionId),
        ),
      );
  });
}

// Personal access tokens.

async function createPersonalToken(
  db: AporiaDb,
  token: NewPersonalToken,
): Promise<PersonalTokenRecord> {
  const rows = await scoped(db, token.userId, async (tx) =>
    tx
      .insert(authPersonalAccessTokens)
      .values({
        id: token.id,
        userId: token.userId,
        name: token.name,
        scopes: [...token.scopes],
        tokenHash: token.tokenHash,
        createdAt: token.now,
        expiresAt: token.expiresAt,
      })
      .returning(),
  );
  return toToken(required(rows));
}

async function listPersonalTokens(
  db: AporiaDb,
  userId: string,
): Promise<readonly PersonalTokenRecord[]> {
  const rows = await scoped(db, userId, async (tx) =>
    tx
      .select()
      .from(authPersonalAccessTokens)
      .where(eq(authPersonalAccessTokens.userId, userId))
      .orderBy(desc(authPersonalAccessTokens.createdAt)),
  );
  return rows.map(toToken);
}

// Like touchSessions, the write carries no account id and goes through auth.touch_personal_token (definer).
async function touchPersonalToken(db: AporiaDb, tokenId: string, usedAt: Date): Promise<void> {
  await db.execute(
    sql`SELECT auth.touch_personal_token(${tokenId}::uuid, ${usedAt.toISOString()}::timestamptz)`,
  );
}

async function revokePersonalToken(
  db: AporiaDb,
  userId: string,
  tokenId: string,
  now: Date,
): Promise<boolean> {
  const rows = await scoped(db, userId, async (tx) =>
    tx
      .update(authPersonalAccessTokens)
      .set({ revokedAt: now })
      .where(
        and(
          eq(authPersonalAccessTokens.id, tokenId),
          eq(authPersonalAccessTokens.userId, userId),
          isNull(authPersonalAccessTokens.revokedAt),
        ),
      )
      .returning({ id: authPersonalAccessTokens.id }),
  );
  return rows.length > 0;
}

async function revokePersonalTokens(db: AporiaDb, userId: string, now: Date): Promise<void> {
  await scoped(db, userId, async (tx) => {
    await tx
      .update(authPersonalAccessTokens)
      .set({ revokedAt: now })
      .where(
        and(
          eq(authPersonalAccessTokens.userId, userId),
          isNull(authPersonalAccessTokens.revokedAt),
        ),
      );
  });
}

// ADR-025 erasure of every auth row for the account. The erasure repository owns the delete order.
async function eraseAccount(db: AporiaDb, userId: string): Promise<void> {
  await eraseAuthAccountRows(db, userId);
}

export function createAuthStore(db: AporiaDb): AuthStore {
  return {
    findAccountByEmail: (email) => findAccountByEmail(db, email),
    findAccountByOAuthSubject: (provider, subject) =>
      findAccountByOAuthSubject(db, provider, subject),
    resolveSession: (tokenHash) => resolveSession(db, tokenHash),
    resolvePersonalToken: (tokenHash) => resolvePersonalToken(db, tokenHash),
    consumeOneTimeToken: (tokenHash, purpose, now) =>
      consumeOneTimeToken(db, tokenHash, purpose, now),
    findAccountById: (userId) => findAccountById(db, userId),
    createAccount: (input) => createAccount(db, input),
    markEmailVerified: (userId, now) => markEmailVerified(db, userId, now),
    findPassword: (userId) => findPassword(db, userId),
    setPassword: (userId, password, now) => setPassword(db, userId, password, now),
    linkOAuthIdentity: (input) => linkOAuthIdentity(db, input),
    issueOneTimeToken: (input) => issueOneTimeToken(db, input),
    createSession: (session) => createSession(db, session),
    listSessions: (userId, now) => listSessions(db, userId, now),
    touchSessions: (touches) => touchSessions(db, touches),
    revokeSession: (userId, sessionId, now) => revokeSession(db, userId, sessionId, now),
    revokeSessions: (userId, now, keepSessionId) => revokeSessions(db, userId, now, keepSessionId),
    createPersonalToken: (token) => createPersonalToken(db, token),
    listPersonalTokens: (userId) => listPersonalTokens(db, userId),
    touchPersonalToken: (tokenId, usedAt) => touchPersonalToken(db, tokenId, usedAt),
    revokePersonalToken: (userId, tokenId, now) => revokePersonalToken(db, userId, tokenId, now),
    revokePersonalTokens: (userId, now) => revokePersonalTokens(db, userId, now),
    eraseAccount: (userId) => eraseAccount(db, userId),
  };
}
