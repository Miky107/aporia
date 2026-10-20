import { jsonb, text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { learner } from "../_shared/pg-schemas";
import { learners } from "./learners";

// Quarantine for legacy mastery data (learner.kcs, learner.learner_competencies, free-text
// assessment_evidence.competency_id) that could not be mapped to a knowledge node while merging into
// graph.mastery. Nothing reads it; operators resolve or drop it. payload keeps the original row.
export const masteryMigrationOrphans = learner.table("mastery_migration_orphans", {
  id: uuidPrimaryKey(),
  learnerId: uuid("learner_id")
    .notNull()
    .references(() => learners.id),
  source: text("source").notNull(),
  sourceKey: text("source_key").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  createdAt: createdAtColumn(),
});
