import { text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { events } from "./events";
import { sessions } from "./sessions";

// Append-only (ADR-018 amendment).
export const reflections = interaction.table("reflections", {
  id: uuidPrimaryKey(),
  sessionId: uuid("session_id")
    .notNull()
    .references(() => sessions.id),
  fromEventId: text("from_event_id").references(() => events.id),
  toEventId: text("to_event_id").references(() => events.id),
  summary: text("summary").notNull(),
  pointers: uuid("pointers").array(),
  createdAt: createdAtColumn(),
});
