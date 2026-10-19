import { integer, text, uuid } from "drizzle-orm/pg-core";
import { uuidPrimaryKey } from "../_shared/columns";
import { knowledge } from "../_shared/pg-schemas";
import { embedding1024 } from "../_types/vector";
import { tsvector } from "../_types/tsvector";
import { sourceDocuments } from "./source_documents";

export const sourceSpans = knowledge.table("source_spans", {
  id: uuidPrimaryKey(),
  documentId: uuid("document_id")
    .notNull()
    .references(() => sourceDocuments.id),
  sectionPath: text("section_path").array(),
  page: integer("page"),
  kind: text("kind"),
  content: text("content").notNull(),
  tsv: tsvector("tsv"),
  embedding: embedding1024("embedding"),
  position: integer("position").notNull(),
});
