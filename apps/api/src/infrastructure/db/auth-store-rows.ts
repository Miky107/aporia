import { sql } from "drizzle-orm";
import {
  withUserScope,
  type AporiaDriverDb,
  type AporiaTx,
  type authPasswordCredentials,
  type authPersonalAccessTokens,
  type authSessions,
  type authUsers,
} from "@aporia/db";
import type {
  AccountRecord,
  PasswordRecord,
  PersonalTokenRecord,
  SessionRecord,
} from "../../ports/auth-store.js";

export type AuthTx = AporiaTx;

// Typed selects return timestamptz as Date; db.execute returns it as PostgreSQL text. The mappers accept both.
export type Stamp = Date | string;
export type AccountRow = Pick<
  typeof authUsers.$inferSelect,
  "id" | "email" | "displayName" | "tenantId"
> & {
  verifiedAt: Stamp | null;
  createdAt: Stamp;
};
export type SessionRow = Pick<typeof authSessions.$inferSelect, "id" | "userId"> & {
  createdAt: Stamp;
  lastSeenAt: Stamp;
  idleExpiresAt: Stamp;
  absoluteExpiresAt: Stamp;
  revokedAt: Stamp | null;
};
export type TokenRow = Pick<
  typeof authPersonalAccessTokens.$inferSelect,
  "id" | "userId" | "name" | "scopes"
> & {
  createdAt: Stamp;
  lastUsedAt: Stamp | null;
  expiresAt: Stamp;
  revokedAt: Stamp | null;
};

// Definer functions return raw table rows; these aliases give the camelCase keys the row types above expect.
export const accountColumns = sql`id, email, verified_at AS "verifiedAt", display_name AS "displayName", tenant_id AS "tenantId", created_at AS "createdAt"`;
export const sessionColumns = sql`id, user_id AS "userId", created_at AS "createdAt", last_seen_at AS "lastSeenAt", idle_expires_at AS "idleExpiresAt", absolute_expires_at AS "absoluteExpiresAt", revoked_at AS "revokedAt"`;
export const tokenColumns = sql`id, user_id AS "userId", name, scopes, created_at AS "createdAt", last_used_at AS "lastUsedAt", expires_at AS "expiresAt", revoked_at AS "revokedAt"`;

// db.execute yields PostgreSQL text such as "2026-10-20 12:01:00.5+00"; ISO 8601 with an offset parses everywhere.
function toDate(value: Stamp): Date {
  if (value instanceof Date) return value;
  return new Date(value.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"));
}

function toDateOrNull(value: Stamp | null): Date | null {
  return value === null ? null : toDate(value);
}

export function toAccount(row: AccountRow): AccountRecord {
  return {
    id: row.id,
    email: row.email,
    emailVerified: row.verifiedAt !== null,
    displayName: row.displayName,
    tenantId: row.tenantId,
    createdAt: toDate(row.createdAt),
  };
}

export function toPassword(row: typeof authPasswordCredentials.$inferSelect): PasswordRecord {
  // The table's CHECK constraint pins the algorithm to argon2id.
  return { userId: row.userId, algorithm: "argon2id", params: row.params, hash: row.hash };
}

export function toSession(row: SessionRow): SessionRecord {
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

export function toToken(row: TokenRow): PersonalTokenRecord {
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

export function first<R, T>(rows: readonly R[], map: (row: R) => T): T | undefined {
  const row = rows[0];
  return row === undefined ? undefined : map(row);
}

export function required<R>(rows: readonly R[]): R {
  const row = rows[0];
  if (row === undefined) throw new Error("expected a row from INSERT ... RETURNING");
  return row;
}

// withUserScope sets app.user_id with set_config(..., true), so the setting is transaction-local and never leaks to
// pooled connections.
export function scoped<T>(
  db: AporiaDriverDb,
  userId: string,
  work: (tx: AuthTx) => Promise<T>,
): Promise<T> {
  return withUserScope(db, userId, work);
}

export function passwordValues(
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
