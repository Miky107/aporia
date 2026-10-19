import { jsonb, text, uuid } from "drizzle-orm/pg-core";
import { timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { learningContracts } from "../learner/learning_contracts";
import { learners } from "../learner/learners";
import { projects } from "../project/projects";
import { threads } from "./threads";

// ADR-024: every session belongs to exactly one thread.
export const sessions = interaction.table("sessions", {
  id: uuidPrimaryKey(),
  threadId: uuid("thread_id")
    .notNull()
    .references(() => threads.id),
  learnerId: uuid("learner_id")
    .notNull()
    .references(() => learners.id),
  projectId: uuid("project_id").references(() => projects.id),
  contractId: uuid("contract_id").references(() => learningContracts.id),
  mode: text("mode").notNull(),
  autonomy: text("autonomy"),
  startedAt: timestampTz("started_at").notNull().defaultNow(),
  endedAt: timestampTz("ended_at"),
  summary: jsonb("summary").$type<Record<string, unknown>>(),
});
