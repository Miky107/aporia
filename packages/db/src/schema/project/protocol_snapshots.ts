import { jsonb, uuid } from "drizzle-orm/pg-core";
import { timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { project } from "../_shared/pg-schemas";

// Immutable (append-only trigger in the hand-written migration).
// experiment_id -> experiments.id is a DEFERRABLE foreign key added in SQL to break the import cycle.
export const protocolSnapshots = project.table("protocol_snapshots", {
  id: uuidPrimaryKey(),
  experimentId: uuid("experiment_id").notNull(),
  content: jsonb("content").notNull(),
  frozenAt: timestampTz("frozen_at").notNull().defaultNow(),
});
