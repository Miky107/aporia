-- Study materials ingestion (ADR-042). Learner-owned documents and their chunks live in their own pg schema. Chunks carry a
-- generated tsvector for the full-text leg and sealed embeddings (ciphertext, no pgvector column). RLS confines both
-- tables to owner_id = security.current_user_id().
CREATE SCHEMA IF NOT EXISTS "materials";--> statement-breakpoint
CREATE TABLE "materials"."chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"ordinal" integer NOT NULL,
	"section_path" text[] DEFAULT '{}'::text[] NOT NULL,
	"kind" text NOT NULL,
	"page" integer,
	"content" text NOT NULL,
	"tsv" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple', content)) STORED,
	"embedding_key_version" integer NOT NULL,
	"embedding_ciphertext" text NOT NULL,
	"embedding_model" text NOT NULL,
	CONSTRAINT "materials_chunks_document_ordinal_unique" UNIQUE("document_id","ordinal")
);
--> statement-breakpoint
CREATE TABLE "materials"."documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"origin" text NOT NULL,
	"origin_url" text,
	"mime" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"blob_key" text NOT NULL,
	"status" text NOT NULL,
	"failure_code" text,
	"chunk_count" integer DEFAULT 0 NOT NULL,
	"summary" text,
	"outline" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "materials_documents_owner_sha256_unique" UNIQUE("owner_id","sha256"),
	CONSTRAINT "materials_documents_blob_key_unique" UNIQUE("blob_key"),
	CONSTRAINT "materials_documents_kind_check" CHECK ("materials"."documents"."kind" IN ('pdf', 'html', 'markdown', 'text', 'code')),
	CONSTRAINT "materials_documents_origin_check" CHECK ("materials"."documents"."origin" IN ('upload', 'url', 'git')),
	CONSTRAINT "materials_documents_status_check" CHECK ("materials"."documents"."status" IN ('queued', 'processing', 'ready', 'failed')),
	CONSTRAINT "materials_documents_size_check" CHECK ("materials"."documents"."size_bytes" >= 0),
	CONSTRAINT "materials_documents_sha256_check" CHECK ("materials"."documents"."sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "materials"."chunks" ADD CONSTRAINT "chunks_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "materials"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "materials_chunks_tsv_idx" ON "materials"."chunks" USING gin ("tsv");--> statement-breakpoint
CREATE INDEX "materials_chunks_owner_idx" ON "materials"."chunks" USING btree ("owner_id");--> statement-breakpoint
SELECT security.apply_rls('materials.documents', 'owner_id = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('materials.chunks', 'owner_id = security.current_user_id()');--> statement-breakpoint
GRANT USAGE ON SCHEMA materials TO aporia_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON materials.documents, materials.chunks TO aporia_app;
