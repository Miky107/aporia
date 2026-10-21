import { sql } from "drizzle-orm";
import { check, index, text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { auth } from "../_shared/pg-schemas";
import { bytea } from "../_types/bytea";
import { authUsers } from "./users";

// Personal access tokens for non-browser clients, sent as "Authorization: Bearer apt_..." (ADR-037 sections 1 and 4).
export const authPersonalAccessTokens = auth.table(
  "personal_access_tokens",
  {
    id: uuidPrimaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    scopes: text("scopes").array().$type<("read" | "write")[]>().notNull(),
    tokenHash: bytea("token_hash").notNull().unique(),
    createdAt: createdAtColumn(),
    lastUsedAt: timestampTz("last_used_at"),
    expiresAt: timestampTz("expires_at").notNull(),
    revokedAt: timestampTz("revoked_at"),
  },
  (table) => [
    check(
      "auth_personal_access_tokens_name_length",
      sql`char_length(${table.name}) between 1 and 80`,
    ),
    check(
      "auth_personal_access_tokens_scopes_check",
      sql`cardinality(${table.scopes}) >= 1 and ${table.scopes} <@ array['read', 'write']::text[]`,
    ),
    check(
      "auth_personal_access_tokens_token_hash_length",
      sql`octet_length(${table.tokenHash}) = 32`,
    ),
    index("auth_personal_access_tokens_user_id_idx").on(table.userId),
  ],
);
