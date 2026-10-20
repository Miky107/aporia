import { index, jsonb, text, uuid } from "drizzle-orm/pg-core";
import { uuidPrimaryKey } from "../_shared/columns";
import { knowledge } from "../_shared/pg-schemas";

// created_by NULL marks curated, shared knowledge (readable by every learner, see RLS in the hand-written migration).
export const knowledgeNodes = knowledge.table(
  "knowledge_nodes",
  {
    id: uuidPrimaryKey(),
    type: text("type").notNull(),
    title: text("title").notNull(),
    summary: jsonb("summary"),
    domain: text("domain").array(),
    origin: text("origin"),
    verification: text("verification"),
    cognitiveOps: text("cognitive_ops").array(),
    representations: text("representations").array(),
    misconceptions: jsonb("misconceptions"),
    createdBy: uuid("created_by"),
  },
  (table) => [
    index("knowledge_nodes_domain_gin_idx").using("gin", table.domain),
    index("knowledge_nodes_type_idx").on(table.type),
  ],
);
