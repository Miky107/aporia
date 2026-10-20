import { jsonb, real, text, uuid } from "drizzle-orm/pg-core";
import { timestampTz } from "../_shared/columns";
import { learner } from "../_shared/pg-schemas";

// Compatibility view over graph.mastery (R-10 section 2.1, risk R4), kept for one release.
// Created by the hand-written migration with security_invoker, so graph.mastery RLS still applies.
// competency_id is the knowledge node id rendered as text. Read-only: write through the projector.
export const learnerCompetencies = learner
  .view("learner_competencies", {
    learnerId: uuid("learner_id").notNull(),
    competencyId: text("competency_id").notNull(),
    state: text("state").notNull(),
    estimate: real("estimate"),
    uncertainty: real("uncertainty"),
    nextReviewAt: timestampTz("next_review_at"),
    helpProfile: jsonb("help_profile"),
    selfReport: jsonb("self_report"),
    updatedAt: timestampTz("updated_at").notNull(),
  })
  .existing();
