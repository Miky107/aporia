import { sql } from "drizzle-orm";
import { index, jsonb, text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { learningContracts } from "../learner/learning_contracts";
import { learners } from "../learner/learners";

export const threadMode = interaction.enum("thread_mode", [
  "learn",
  "practice",
  "studio",
  "research",
  "debug",
]);
export const threadState = interaction.enum("thread_state", [
  "active",
  "paused",
  "closed",
  "archived",
]);
export const experimentArm = interaction.enum("experiment_arm", ["aporia", "aporia-chat"]);

// ADR-024. Cyclic references (last_moment_id -> moments, root_goal_node_id -> project.graph_nodes)
// are plain uuid columns here and get DEFERRABLE foreign keys in the hand-written SQL migration.
export const threads = interaction.table(
  "threads",
  {
    id: uuidPrimaryKey(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
    title: text("title").notNull(),
    mode: threadMode("mode").notNull(),
    state: threadState("state").notNull().default("active"),
    contractId: uuid("contract_id").references(() => learningContracts.id),
    rootGoalNodeId: uuid("root_goal_node_id"),
    lastMomentId: uuid("last_moment_id"),
    experimentArm: experimentArm("experiment_arm"),
    // Discovery Engine position (EngineSnapshot); null until the first turn that reaches the decision step.
    engine: jsonb("engine"),
    // BCP-47 tag chosen for the thread. Format is validated by the repository, not by a CHECK (see 0014_notebook_review).
    lang: text("lang"),
    archivedAt: timestampTz("archived_at"),
    createdAt: createdAtColumn(),
    updatedAt: timestampTz("updated_at").notNull().defaultNow(),
  },
  (table) => [
    // Full-text search over titles (threads.search). Expression must match the query in the thread repository.
    index("threads_title_fts_idx").using(
      "gin",
      sql`to_tsvector('simple', coalesce(${table.title}, ''))`,
    ),
  ],
);
