import { integer, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { knowledge } from "../_shared/pg-schemas";
import { knowledgeNodes } from "./knowledge_nodes";
import { sourceDocuments } from "./source_documents";
import { sourceSpans } from "./source_spans";

export const nodeSources = knowledge.table(
  "node_sources",
  {
    nodeId: uuid("node_id")
      .notNull()
      .references(() => knowledgeNodes.id),
    documentId: uuid("document_id")
      .notNull()
      .references(() => sourceDocuments.id),
    spanId: uuid("span_id")
      .notNull()
      .references(() => sourceSpans.id),
    section: text("section").array(),
    page: integer("page"),
  },
  (table) => [primaryKey({ columns: [table.nodeId, table.spanId] })],
);
