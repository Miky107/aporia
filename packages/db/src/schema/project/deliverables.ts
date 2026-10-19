import { integer, text, uuid } from "drizzle-orm/pg-core";
import { uuidPrimaryKey } from "../_shared/columns";
import { project } from "../_shared/pg-schemas";
import { projects } from "./projects";

export const deliverables = project.table("deliverables", {
  id: uuidPrimaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id),
  type: text("type").notNull(),
  version: integer("version").notNull().default(1),
  storageRef: text("storage_ref"),
  generatedFrom: text("generated_from").array(),
});
