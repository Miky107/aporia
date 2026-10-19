import { primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { timestampTz } from "../_shared/columns";
import { learner } from "../_shared/pg-schemas";
import { sourceDocuments } from "../knowledge/source_documents";
import { learners } from "./learners";

// Projection: one row per learner, document and section path.
export const coverageLedger = learner.table(
  "coverage_ledger",
  {
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
    documentId: uuid("document_id")
      .notNull()
      .references(() => sourceDocuments.id),
    sectionPath: text("section_path").array().notNull(),
    introducedAt: timestampTz("introduced_at"),
    practicedAt: timestampTz("practiced_at"),
    demonstratedAt: timestampTz("demonstrated_at"),
    reviewedAt: timestampTz("reviewed_at"),
  },
  (table) => [primaryKey({ columns: [table.learnerId, table.documentId, table.sectionPath] })],
);
