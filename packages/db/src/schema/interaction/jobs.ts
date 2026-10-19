import { jsonb, real, text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";

// Not tied to a session; RLS uses owner_id = current user.
export const jobs = interaction.table("jobs", {
  id: uuidPrimaryKey(),
  kind: text("kind").notNull(),
  ownerId: uuid("owner_id").notNull(),
  status: text("status").notNull(),
  progress: real("progress"),
  budget: jsonb("budget"),
  spent: jsonb("spent"),
  resultRef: text("result_ref"),
  createdAt: createdAtColumn(),
});
