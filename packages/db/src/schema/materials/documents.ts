import { sql } from "drizzle-orm";
import { bigint, check, integer, jsonb, pgSchema, text, unique, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, timestampTz, uuidPrimaryKey } from "../_shared/columns";

// Study materials (ADR-042). The pg schema is declared here, next to its first table, so the materials context stays
// self-contained; _shared/pg-schemas.ts is the usual home for the other contexts and can adopt this line later.
export const materials = pgSchema("materials");

// One learner-owned study material. The original lives in the blob store under blob_key, sealed at rest (AES-GCM,
// AAD owner and material id). The sha256 of the plaintext dedupes uploads per owner.
// RLS confines every row to owner_id = security.current_user_id() (migration 0015_materials_ingestion).
export const materialDocuments = materials.table(
  "documents",
  {
    id: uuidPrimaryKey(),
    ownerId: uuid("owner_id").notNull(),
    title: text("title").notNull(),
    kind: text("kind").notNull(),
    origin: text("origin").notNull(),
    originUrl: text("origin_url"),
    mime: text("mime").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    sha256: text("sha256").notNull(),
    blobKey: text("blob_key").notNull(),
    status: text("status").notNull(),
    failureCode: text("failure_code"),
    chunkCount: integer("chunk_count").notNull().default(0),
    summary: text("summary"),
    outline: jsonb("outline")
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: createdAtColumn(),
    updatedAt: timestampTz("updated_at").notNull().defaultNow(),
  },
  (table) => [
    check(
      "materials_documents_kind_check",
      sql`${table.kind} IN ('pdf', 'html', 'markdown', 'text', 'code')`,
    ),
    check("materials_documents_origin_check", sql`${table.origin} IN ('upload', 'url', 'git')`),
    check(
      "materials_documents_status_check",
      sql`${table.status} IN ('queued', 'processing', 'ready', 'failed')`,
    ),
    check("materials_documents_size_check", sql`${table.sizeBytes} >= 0`),
    check("materials_documents_sha256_check", sql`${table.sha256} ~ '^[0-9a-f]{64}$'`),
    unique("materials_documents_owner_sha256_unique").on(table.ownerId, table.sha256),
    unique("materials_documents_blob_key_unique").on(table.blobKey),
  ],
);
