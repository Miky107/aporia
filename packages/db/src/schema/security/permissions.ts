import { jsonb, text, uuid } from "drizzle-orm/pg-core";
import { timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { security } from "../_shared/pg-schemas";
import { projects } from "../project/projects";

export const permissions = security.table("permissions", {
  id: uuidPrimaryKey(),
  userId: uuid("user_id").notNull(),
  projectId: uuid("project_id").references(() => projects.id),
  capabilityId: text("capability_id").notNull(),
  scope: jsonb("scope"),
  grantedAt: timestampTz("granted_at").notNull().defaultNow(),
  revokedAt: timestampTz("revoked_at"),
});
