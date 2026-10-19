import { integer, jsonb, real, text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { learner } from "../_shared/pg-schemas";
import { activities } from "../interaction/activities";
import { sessions } from "../interaction/sessions";
import { learners } from "./learners";

export const assessmentEvidence = learner.table("assessment_evidence", {
  id: uuidPrimaryKey(),
  learnerId: uuid("learner_id")
    .notNull()
    .references(() => learners.id),
  competencyId: text("competency_id").notNull(),
  activityId: uuid("activity_id").references(() => activities.id),
  sessionId: uuid("session_id").references(() => sessions.id),
  kind: text("kind").notNull(),
  outcome: text("outcome"),
  weight: real("weight"),
  confidence: real("confidence"),
  helpLevel: integer("help_level"),
  verifier: jsonb("verifier"),
  interpretation: jsonb("interpretation"),
  response: jsonb("response"),
  createdAt: createdAtColumn(),
});
