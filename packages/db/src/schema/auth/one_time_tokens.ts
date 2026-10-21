import { sql } from "drizzle-orm";
import { check, index, text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { auth } from "../_shared/pg-schemas";
import { bytea } from "../_types/bytea";
import { authUsers } from "./users";

// Single-use links for email verification and password reset (ADR-037 section 3).
// consume_one_time_token (0007 migration) marks consumed_at atomically.
export const authOneTimeTokens = auth.table(
  "one_time_tokens",
  {
    id: uuidPrimaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    purpose: text("purpose").notNull(),
    tokenHash: bytea("token_hash").notNull().unique(),
    createdAt: createdAtColumn(),
    expiresAt: timestampTz("expires_at").notNull(),
    consumedAt: timestampTz("consumed_at"),
  },
  (table) => [
    check(
      "auth_one_time_tokens_purpose_check",
      sql`${table.purpose} in ('verify_email', 'reset_password')`,
    ),
    check("auth_one_time_tokens_token_hash_length", sql`octet_length(${table.tokenHash}) = 32`),
    index("auth_one_time_tokens_user_id_idx").on(table.userId),
  ],
);
