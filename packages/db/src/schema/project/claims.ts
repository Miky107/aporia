import { text, uuid } from "drizzle-orm/pg-core";
import { uuidPrimaryKey } from "../_shared/columns";
import { project } from "../_shared/pg-schemas";
import { graphNodes } from "./graph_nodes";
import { projects } from "./projects";

export const claims = project.table("claims", {
  id: uuidPrimaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id),
  nodeId: uuid("node_id")
    .notNull()
    .references(() => graphNodes.id),
  statement: text("statement").notNull(),
  falsifier: text("falsifier"),
  status: text("status").notNull(),
});
