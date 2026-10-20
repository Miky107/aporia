import { type AnyPgColumn, integer, jsonb, text, unique, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { events } from "./events";
import { sessions } from "./sessions";
import { threads } from "./threads";

// Append-only (trigger in the hand-written migration). fig_number is assigned per thread.
// Pin names live in interaction.moment_pins: a mutable name cannot sit on an immutable row (R-10 section 5).
// spec may carry a sealed envelope (crypto/envelope.ts).
export const moments = interaction.table(
  "moments",
  {
    id: uuidPrimaryKey(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => threads.id),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id),
    parentMomentId: uuid("parent_moment_id").references((): AnyPgColumn => moments.id),
    turnEventId: text("turn_event_id")
      .notNull()
      .references(() => events.id),
    figNumber: integer("fig_number").notNull(),
    title: text("title").notNull(),
    spec: jsonb("spec").$type<Record<string, unknown>>().notNull(),
    userParams: jsonb("user_params")
      .$type<Record<string, number | string | boolean>>()
      .notNull()
      .default({}),
    thumbRef: text("thumb_ref"),
    createdAt: createdAtColumn(),
  },
  (table) => [unique("moments_thread_fig_unique").on(table.threadId, table.figNumber)],
);
