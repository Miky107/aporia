import { boolean, index, jsonb, primaryKey, real, uuid } from "drizzle-orm/pg-core";
import { timestampTz } from "../_shared/columns";
import { graph } from "../_shared/pg-schemas";
import { knowledgeNodes } from "../knowledge/knowledge_nodes";
import { learningContracts } from "../learner/learning_contracts";
import { learners } from "../learner/learners";

// ZPD frontier projection (R-10 section 3.3): candidate concepts per (learner, contract), best first.
// Only rows for the concept an event touched and its direct dependents are rewritten per event.
export const graphFrontier = graph.table(
  "frontier",
  {
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    contractId: uuid("contract_id")
      .notNull()
      .references(() => learningContracts.id, { onDelete: "cascade" }),
    knId: uuid("kn_id")
      .notNull()
      .references(() => knowledgeNodes.id),
    score: real("score").notNull(),
    stretch: boolean("stretch").notNull().default(false),
    reason: jsonb("reason").$type<Record<string, unknown>>().notNull(),
    updatedAt: timestampTz("updated_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.learnerId, table.contractId, table.knId] }),
    index("graph_frontier_learner_contract_score_idx").on(
      table.learnerId,
      table.contractId,
      table.score.desc(),
    ),
  ],
);
