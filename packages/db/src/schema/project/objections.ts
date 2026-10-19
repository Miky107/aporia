import { jsonb, text, uuid } from "drizzle-orm/pg-core";
import { uuidPrimaryKey } from "../_shared/columns";
import { project } from "../_shared/pg-schemas";
import { projects } from "./projects";

export const objections = project.table("objections", {
  id: uuidPrimaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id),
  perspective: text("perspective").notNull(),
  content: text("text").notNull(),
  response: jsonb("response"),
  status: text("status").notNull(),
});
