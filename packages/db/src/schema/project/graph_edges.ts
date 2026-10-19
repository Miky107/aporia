import { real, text, uuid } from "drizzle-orm/pg-core";
import { bitemporalColumns, uuidPrimaryKey } from "../_shared/columns";
import { project } from "../_shared/pg-schemas";
import { graphNodes } from "./graph_nodes";
import { projects } from "./projects";

// Indexes (project_id, from_id) and (project_id, to_id) are in the hand-written migration.
export const graphEdges = project.table("graph_edges", {
  id: uuidPrimaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id),
  fromId: uuid("from_id")
    .notNull()
    .references(() => graphNodes.id),
  toId: uuid("to_id")
    .notNull()
    .references(() => graphNodes.id),
  type: text("type").notNull(),
  weight: real("weight"),
  ...bitemporalColumns(),
});
