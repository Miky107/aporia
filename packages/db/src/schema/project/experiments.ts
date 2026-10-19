import { boolean, jsonb, text, uuid } from "drizzle-orm/pg-core";
import { uuidPrimaryKey } from "../_shared/columns";
import { project } from "../_shared/pg-schemas";
import { graphNodes } from "./graph_nodes";
import { protocolSnapshots } from "./protocol_snapshots";
import { projects } from "./projects";

export const experiments = project.table("experiments", {
  id: uuidPrimaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id),
  nodeId: uuid("node_id")
    .notNull()
    .references(() => graphNodes.id),
  protocolSnapshotId: uuid("protocol_snapshot_id").references(() => protocolSnapshots.id),
  env: jsonb("env"),
  inputsRef: text("inputs_ref"),
  outputsRef: text("outputs_ref"),
  status: text("status").notNull(),
  negative: boolean("negative").notNull().default(false),
});
