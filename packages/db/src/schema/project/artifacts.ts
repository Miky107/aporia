import { text, uuid } from "drizzle-orm/pg-core";
import { uuidPrimaryKey } from "../_shared/columns";
import { project } from "../_shared/pg-schemas";
import { graphNodes } from "./graph_nodes";
import { projects } from "./projects";

// current_version_id -> artifact_versions.id is a DEFERRABLE foreign key added in SQL (import cycle).
export const artifacts = project.table("artifacts", {
  id: uuidPrimaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id),
  nodeId: uuid("node_id").references(() => graphNodes.id),
  kind: text("kind").notNull(),
  currentVersionId: uuid("current_version_id"),
});
