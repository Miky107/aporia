import { sql } from "drizzle-orm";
import { index, integer, text, unique, uuid } from "drizzle-orm/pg-core";
import { uuidPrimaryKey } from "../_shared/columns";
import { tsvector } from "../_types/tsvector";
import { materialDocuments, materials } from "./documents";

// Passages of one study material. Embeddings are sealed with the vault-keyed envelope (AES-256-GCM, AAD materials:<learnerId>),
// so the vector is stored as ciphertext and never as a pgvector column. content and tsv are plaintext (ADR-042 open question 6).
export const materialChunks = materials.table(
  "chunks",
  {
    id: uuidPrimaryKey(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => materialDocuments.id, { onDelete: "cascade" }),
    ownerId: uuid("owner_id").notNull(),
    ordinal: integer("ordinal").notNull(),
    sectionPath: text("section_path")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    kind: text("kind").notNull(),
    page: integer("page"),
    content: text("content").notNull(),
    tsv: tsvector("tsv").generatedAlwaysAs(sql`to_tsvector('simple', content)`),
    embeddingKeyVersion: integer("embedding_key_version").notNull(),
    embeddingCiphertext: text("embedding_ciphertext").notNull(),
    embeddingModel: text("embedding_model").notNull(),
  },
  (table) => [
    unique("materials_chunks_document_ordinal_unique").on(table.documentId, table.ordinal),
    index("materials_chunks_tsv_idx").using("gin", table.tsv),
    index("materials_chunks_owner_idx").on(table.ownerId),
  ],
);
