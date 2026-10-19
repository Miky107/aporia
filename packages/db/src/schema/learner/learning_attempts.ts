import { integer, jsonb, text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { learner } from "../_shared/pg-schemas";
import { activities } from "../interaction/activities";
import { learners } from "./learners";

export const learningAttempts = learner.table("learning_attempts", {
  id: uuidPrimaryKey(),
  learnerId: uuid("learner_id")
    .notNull()
    .references(() => learners.id),
  activityId: uuid("activity_id")
    .notNull()
    .references(() => activities.id),
  phase: text("phase"),
  response: jsonb("response"),
  durationMs: integer("duration_ms"),
  createdAt: createdAtColumn(),
});
