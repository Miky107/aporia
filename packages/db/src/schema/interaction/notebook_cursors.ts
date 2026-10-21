import { text, uuid } from "drizzle-orm/pg-core";
import { timestampTz } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { learners } from "../learner/learners";

// Projection progress per learner: the ULID of the last event the notebook projector has absorbed.
export const notebookCursors = interaction.table("notebook_cursors", {
  learnerId: uuid("learner_id")
    .primaryKey()
    .references(() => learners.id),
  lastEventId: text("last_event_id"),
  updatedAt: timestampTz("updated_at").notNull().defaultNow(),
});
