import { jsonb, text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { learningObjectives } from "../knowledge/learning_objectives";
import { moments } from "./moments";
import { sessions } from "./sessions";

// Projection of activity.render (rebuildable via rebuild_projections).
export const activities = interaction.table("activities", {
  id: uuidPrimaryKey(),
  sessionId: uuid("session_id")
    .notNull()
    .references(() => sessions.id),
  objectiveId: uuid("objective_id").references(() => learningObjectives.id),
  momentId: uuid("moment_id").references(() => moments.id),
  schema: jsonb("schema").notNull(),
  strategy: text("strategy"),
  phase: text("phase"),
  createdAt: createdAtColumn(),
});
