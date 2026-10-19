import { real, text, uuid } from "drizzle-orm/pg-core";
import { uuidPrimaryKey } from "../_shared/columns";
import { knowledge } from "../_shared/pg-schemas";
import { knowledgeNodes } from "./knowledge_nodes";
import { sourceSpans } from "./source_spans";

export const knowledgeEdges = knowledge.table("knowledge_edges", {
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
});
