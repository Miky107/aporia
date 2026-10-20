import { index, text, unique, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { knowledge } from "../_shared/pg-schemas";
import { learningObjectives } from "./learning_objectives";
import { sourceDocuments } from "./source_documents";

// SPEC-07: maps the author's structure (document sections) onto the knowledge structure (objectives).
// origin `inferred` marks prerequisites the material never covers.
export const sectionObjectiveLinks = knowledge.table(
  "section_objective_links",
  {
    id: uuidPrimaryKey(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => sourceDocuments.id),
    sectionPath: text("section_path").array().notNull(),
    objectiveId: uuid("objective_id")
      .notNull()
      .references(() => learningObjectives.id),
    origin: text("origin").notNull().default("author"),
    createdAt: createdAtColumn(),
  },
  (table) => [
    unique("section_objective_links_unique").on(table.documentId, table.sectionPath, table.objectiveId),
    index("section_objective_links_objective_id_idx").on(table.objectiveId),
  ],
);
