import { jsonb, real, text, uuid } from "drizzle-orm/pg-core";
import { uuidPrimaryKey } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { activities } from "./activities";
import { sessions } from "./sessions";

export const decisions = interaction.table("decisions", {
  id: uuidPrimaryKey(),
  sessionId: uuid("session_id")
    .notNull()
    .references(() => sessions.id),
  activityId: uuid("activity_id").references(() => activities.id),
  decision: jsonb("decision").notNull(),
  policiesApplied: text("policies_applied").array(),
  rejected: jsonb("rejected"),
  model: text("model"),
  cost: real("cost"),
});
