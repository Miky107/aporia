import { sql } from "drizzle-orm";
import { check, jsonb, text, uuid } from "drizzle-orm/pg-core";
import { timestampTz } from "../_shared/columns";
import { auth } from "../_shared/pg-schemas";
import { authUsers } from "./users";

interface Argon2ParamsColumn {
  readonly m: number;
  readonly t: number;
  readonly p: number;
}

// One argon2id hash per account (ADR-037 section 5). The PHC string carries its own salt.
export const authPasswordCredentials = auth.table(
  "password_credentials",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    algorithm: text("algorithm").notNull().default("argon2id"),
    params: jsonb("params").$type<Argon2ParamsColumn>().notNull(),
    hash: text("hash").notNull(),
    updatedAt: timestampTz("updated_at").notNull().defaultNow(),
  },
  (table) => [
    check("auth_password_credentials_algorithm_check", sql`${table.algorithm} = 'argon2id'`),
  ],
);
