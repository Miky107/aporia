import { jsonb, primaryKey, real, text, uuid } from "drizzle-orm/pg-core";
import { timestampTz } from "../_shared/columns";
import { learner } from "../_shared/pg-schemas";
import { learners } from "./learners";

// Projection: rebuildable from interaction.events via interaction.rebuild_projections().
export const learnerCompetencies = learner.table(
  "learner_competencies",
  {
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
    competencyId: text("competency_id").notNull(),
    state: text("state").notNull(),
    estimate: real("estimate"),
    uncertainty: real("uncertainty"),
    nextReviewAt: timestampTz("next_review_at"),
    helpProfile: jsonb("help_profile"),
    selfReport: jsonb("self_report"),
    updatedAt: timestampTz("updated_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.learnerId, table.competencyId] })],
);
