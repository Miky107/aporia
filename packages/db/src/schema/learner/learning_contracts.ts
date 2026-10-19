import { integer, jsonb, text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { learner } from "../_shared/pg-schemas";
import { learners } from "./learners";

export const learningContracts = learner.table("learning_contracts", {
  id: uuidPrimaryKey(),
  learnerId: uuid("learner_id")
    .notNull()
    .references(() => learners.id),
  objective: text("objective").notNull(),
  documentIds: text("document_ids").array(),
  mandatoryObjectives: text("mandatory_objectives").array(),
  branches: text("branches").array(),
  finalEval: jsonb("final_eval"),
  closeCondition: jsonb("close_condition"),
  version: integer("version").notNull().default(1),
  createdAt: createdAtColumn(),
});
