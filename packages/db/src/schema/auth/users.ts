import { text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { auth } from "../_shared/pg-schemas";
import { citext } from "../_types/citext";

// Identity source (ADR-037 section 8). The unique constraint on citext makes the email case-insensitive.
// tenant_id is resolved by middleware and never carried in a token; the default is the single-tenant id.
export const authUsers = auth.table("users", {
  id: uuidPrimaryKey(),
  email: citext("email").notNull().unique(),
  verifiedAt: timestampTz("verified_at"),
  displayName: text("display_name"),
  tenantId: uuid("tenant_id").notNull().default("00000000-0000-4000-8000-000000000001"),
  createdAt: createdAtColumn(),
  updatedAt: timestampTz("updated_at").notNull().defaultNow(),
});
