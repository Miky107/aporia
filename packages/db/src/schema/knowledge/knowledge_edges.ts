import { sql } from "drizzle-orm";
import { index, real, text, uuid } from "drizzle-orm/pg-core";
import { bitemporalColumns, uuidPrimaryKey } from "../_shared/columns";
import { knowledge } from "../_shared/pg-schemas";
import { knowledgeNodes } from "./knowledge_nodes";
import { sourceSpans } from "./source_spans";

// Shared layer edges are bitemporal too (R-10 section 2.4): a curriculum revision closes an edge with
// t_invalid instead of rewriting the past of learners who studied under it.
export const knowledgeEdges = knowledge.table(
  "knowledge_edges",
  {
    id: uuidPrimaryKey(),
    fromId: uuid("from_id")
      .notNull()
      .references(() => knowledgeNodes.id),
    toId: uuid("to_id")
      .notNull()
      .references(() => knowledgeNodes.id),
    type: text("type").notNull(),
    weight: real("weight"),
    origin: text("origin"),
    sourceSpanId: uuid("source_span_id").references(() => sourceSpans.id),
    ...bitemporalColumns(),
  },
  (table) => [
    index("knowledge_edges_from_type_idx")
      .on(table.fromId, table.type)
      .where(sql`t_invalid IS NULL`),
    index("knowledge_edges_to_type_idx")
      .on(table.toId, table.type)
      .where(sql`t_invalid IS NULL`),
  ],
);
