import { sql } from "drizzle-orm";
import { index, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { timestampTz } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { learners } from "../learner/learners";
import { events } from "./events";
import { moments } from "./moments";
import { threads } from "./threads";

// Projection of moment.pin / moment.unpin events. One row per pin event; an unpin closes the open row.
// Replaces the mutable moments.pinned_name that violated the append-only rule on moments.
export const momentPins = interaction.table(
  "moment_pins",
  {
    sourceEventId: text("source_event_id")
      .primaryKey()
      .references(() => events.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => threads.id),
    momentId: uuid("moment_id")
      .notNull()
      .references(() => moments.id),
    name: text("name").notNull(),
    pinnedAt: timestampTz("pinned_at").notNull(),
    unpinnedAt: timestampTz("unpinned_at"),
  },
  (table) => [
    uniqueIndex("moment_pins_open_moment_idx")
      .on(table.momentId)
      .where(sql`unpinned_at IS NULL`),
    index("moment_pins_moment_id_pinned_at_idx").on(table.momentId, table.pinnedAt),
    index("moment_pins_learner_thread_open_idx")
      .on(table.learnerId, table.threadId)
      .where(sql`unpinned_at IS NULL`),
  ],
);
