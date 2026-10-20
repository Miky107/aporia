import { boolean, index, integer, primaryKey, smallint, uuid } from "drizzle-orm/pg-core";
import { knowledge } from "../_shared/pg-schemas";
import { learningContracts } from "../learner/learning_contracts";
import { curriculumVersions } from "./curriculum_versions";
import { knowledgeNodes } from "./knowledge_nodes";

// Concepts a contract covers, in author order (SPEC-07 section_objective_links + mandatory_objectives
// + closure). `unlocks` (number of direct dependents inside the scope) is precomputed at publish so the
// frontier score never counts edges at read time.
export const contractScope = knowledge.table(
  "contract_scope",
  {
    contractId: uuid("contract_id")
      .notNull()
      .references(() => learningContracts.id, { onDelete: "cascade" }),
    knId: uuid("kn_id")
      .notNull()
      .references(() => knowledgeNodes.id),
    authorOrder: integer("author_order").notNull(),
    mandatory: boolean("mandatory").notNull().default(false),
    unlocks: smallint("unlocks").notNull().default(0),
    version: integer("version")
      .notNull()
      .references(() => curriculumVersions.version),
  },
  (table) => [
    primaryKey({ columns: [table.contractId, table.knId] }),
    index("contract_scope_kn_id_idx").on(table.knId),
    // max(unlocks) per contract in O(1): the frontier normalises by it on every event.
    index("contract_scope_contract_unlocks_idx").on(table.contractId, table.unlocks.desc()),
  ],
);
