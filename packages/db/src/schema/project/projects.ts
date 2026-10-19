import { jsonb, text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { project } from "../_shared/pg-schemas";

// owner_id is the user id (RLS key); no FK because identity lives outside this database.
export const projects = project.table("projects", {
  id: uuidPrimaryKey(),
  ownerId: uuid("owner_id").notNull(),
  mode: text("mode").notNull(),
  autonomy: text("autonomy"),
  title: text("title").notNull(),
  brief: jsonb("brief"),
  privacy: text("privacy"),
  createdAt: createdAtColumn(),
});
