import { jsonb, real, text, uuid } from "drizzle-orm/pg-core";
import { bitemporalColumns, createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { project } from "../_shared/pg-schemas";
import { embedding1024 } from "../_types/vector";
import { threads } from "../interaction/threads";
import { learners } from "../learner/learners";
import { projects } from "./projects";

// Owner of the graph is the learner (ADR-024). HNSW index on embedding is in the hand-written migration.
export const graphNodes = project.table("graph_nodes", {
  id: uuidPrimaryKey(),
  learnerId: uuid("learner_id")
    .notNull()
    .references(() => learners.id),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id),
  threadId: uuid("thread_id").references(() => threads.id),
  type: text("type").notNull(),
  title: text("title").notNull(),
  body: jsonb("body"),
  provenance: jsonb("provenance"),
  state: text("state").notNull(),
  createdIn: jsonb("created_in"),
  importance: real("importance"),
  embedding: embedding1024("embedding"),
  ...bitemporalColumns(),
  createdAt: createdAtColumn(),
});
