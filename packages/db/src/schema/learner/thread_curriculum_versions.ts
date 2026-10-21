import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, text, unique, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn } from "../_shared/columns";
import { learner } from "../_shared/pg-schemas";
import { threads } from "../interaction/threads";
import { learners } from "./learners";

// Immutable curriculum versions per thread (ADR-036, SPEC-07). A compile job inserts one row; a row is never
// updated. Recompiling the same input (same input_hash) returns the existing row instead of a new version.
export const threadCurriculumVersions = learner.table(
  "thread_curriculum_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    inputHash: text("input_hash").notNull(),
    jobId: uuid("job_id"),
    // The validated model draft as received, and the compiled result: ordered concepts, edges and figures.
    draft: jsonb("draft").notNull(),
    compiled: jsonb("compiled").notNull(),
    createdAt: createdAtColumn(),
  },
  (table) => [
    unique("learner_thread_curriculum_versions_version_unique").on(table.threadId, table.version),
    unique("learner_thread_curriculum_versions_input_unique").on(table.threadId, table.inputHash),
    check("learner_thread_curriculum_versions_version_check", sql`version >= 1`),
    index("learner_thread_curriculum_versions_learner_thread_idx").on(
      table.learnerId,
      table.threadId,
    ),
  ],
);
