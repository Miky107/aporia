import { integer, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { timestampTz } from "../_shared/columns";
import { graph } from "../_shared/pg-schemas";
import { events } from "../interaction/events";
import { learners } from "../learner/learners";

// Where each versioned projector stopped for a learner. A version bump means "rebuild from the log".
export const projectionCursor = graph.table(
  "projection_cursor",
  {
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    projector: text("projector").notNull(),
    version: integer("version").notNull(),
    lastEventId: text("last_event_id").references(() => events.id),
    updatedAt: timestampTz("updated_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.learnerId, table.projector] })],
);
