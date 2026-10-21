import { sql } from "drizzle-orm";
import { check, index, text, unique, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { auth } from "../_shared/pg-schemas";
import { citext } from "../_types/citext";
import { authUsers } from "./users";

// Provider accounts linked to a user. Linking happens only on a provider-verified email (ADR-037 section 6).
export const authOauthIdentities = auth.table(
  "oauth_identities",
  {
    id: uuidPrimaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    subject: text("subject").notNull(),
    email: citext("email").notNull(),
    createdAt: createdAtColumn(),
  },
  (table) => [
    check("auth_oauth_identities_provider_check", sql`${table.provider} in ('google', 'github')`),
    unique("auth_oauth_identities_provider_subject_unique").on(table.provider, table.subject),
    index("auth_oauth_identities_user_id_idx").on(table.userId),
  ],
);
