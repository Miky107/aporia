import { sql } from "drizzle-orm";
import { check, index, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { auth } from "../_shared/pg-schemas";
import { bytea } from "../_types/bytea";
import { authUsers } from "./users";

// Browser sessions (ADR-037 sections 2 and 4). Only SHA-256(token) is stored; the cookie carries the token.
// revoked_at is set, never deleted: resolveSession returns revoked rows and the caller must reject them.
export const authSessions = auth.table(
  "sessions",
  {
    id: uuidPrimaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    tokenHash: bytea("token_hash").notNull().unique(),
    userAgentHash: bytea("user_agent_hash"),
    ipHash: bytea("ip_hash"),
    createdAt: createdAtColumn(),
    lastSeenAt: timestampTz("last_seen_at").notNull(),
    idleExpiresAt: timestampTz("idle_expires_at").notNull(),
    absoluteExpiresAt: timestampTz("absolute_expires_at").notNull(),
    revokedAt: timestampTz("revoked_at"),
  },
  (table) => [
    check("auth_sessions_token_hash_length", sql`octet_length(${table.tokenHash}) = 32`),
    index("auth_sessions_user_id_idx").on(table.userId),
    index("auth_sessions_user_id_active_idx")
      .on(table.userId)
      .where(sql`${table.revokedAt} is null`),
  ],
);
