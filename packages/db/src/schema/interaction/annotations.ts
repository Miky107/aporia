import { jsonb, text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { moments } from "./moments";

// Append-only (ADR-018 amendment).
export const annotations = interaction.table("annotations", {
  id: uuidPrimaryKey(),
  momentId: uuid("moment_id")
    .notNull()
    .references(() => moments.id),
  layer: jsonb("layer").notNull(),
  author: text("author").notNull(),
  createdAt: createdAtColumn(),
});
