-- 0003 additive: ai/graph schemas' tables, knowledge versioning, events.learner_id/thread_id (nullable here;
-- backfilled and set NOT NULL in 0004), assessment_evidence new columns, moment_pins. Nothing is dropped.
CREATE SCHEMA IF NOT EXISTS "ai";--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "graph";--> statement-breakpoint
CREATE TYPE "ai"."invocation_outcome" AS ENUM('ok', 'error', 'timeout', 'refused', 'cached', 'fallback');--> statement-breakpoint
CREATE TABLE "knowledge"."curriculum_versions" (
	"version" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "knowledge"."curriculum_versions_version_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "knowledge"."prereq_closure" (
	"descendant" uuid NOT NULL,
	"ancestor" uuid NOT NULL,
	"depth" smallint NOT NULL,
	"version" integer NOT NULL,
	CONSTRAINT "prereq_closure_descendant_ancestor_pk" PRIMARY KEY("descendant","ancestor")
);
--> statement-breakpoint
CREATE TABLE "knowledge"."contract_scope" (
	"contract_id" uuid NOT NULL,
	"kn_id" uuid NOT NULL,
	"author_order" integer NOT NULL,
	"mandatory" boolean DEFAULT false NOT NULL,
	"unlocks" smallint DEFAULT 0 NOT NULL,
	"version" integer NOT NULL,
	CONSTRAINT "contract_scope_contract_id_kn_id_pk" PRIMARY KEY("contract_id","kn_id")
);
--> statement-breakpoint
CREATE TABLE "knowledge"."section_objective_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"section_path" text[] NOT NULL,
	"objective_id" uuid NOT NULL,
	"origin" text DEFAULT 'author' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "section_objective_links_unique" UNIQUE("document_id","section_path","objective_id")
);
--> statement-breakpoint
CREATE TABLE "learner"."mastery_migration_orphans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"source" text NOT NULL,
	"source_key" text NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interaction"."moment_pins" (
	"source_event_id" text PRIMARY KEY NOT NULL,
	"learner_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL,
	"moment_id" uuid NOT NULL,
	"name" text NOT NULL,
	"pinned_at" timestamp with time zone NOT NULL,
	"unpinned_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "ai"."invocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"session_id" uuid,
	"event_id" text,
	"task_id" text NOT NULL,
	"prompt_id" text NOT NULL,
	"prompt_version" integer NOT NULL,
	"template_hash" text NOT NULL,
	"provider" text NOT NULL,
	"model_id" text NOT NULL,
	"model_version" text,
	"input_hash" text NOT NULL,
	"request_hash" text NOT NULL,
	"output_hash" text,
	"input_tokens" integer,
	"output_tokens" integer,
	"cached_tokens" integer,
	"cost_micro_usd" bigint,
	"latency_ms" integer,
	"outcome" "ai"."invocation_outcome" NOT NULL,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "graph"."mastery" (
	"learner_id" uuid NOT NULL,
	"kn_id" uuid NOT NULL,
	"alpha" real DEFAULT 1 NOT NULL,
	"beta" real DEFAULT 1 NOT NULL,
	"estimate" real GENERATED ALWAYS AS (alpha / (alpha + beta)) STORED,
	"uncertainty" real GENERATED ALWAYS AS (sqrt((alpha * beta)::double precision / (((alpha + beta) * (alpha + beta) * (alpha + beta + 1))::double precision))) STORED,
	"state" text DEFAULT 'not_introduced' NOT NULL,
	"counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"last_transfer_at" timestamp with time zone,
	"last_review_at" timestamp with time zone,
	"next_review_at" timestamp with time zone,
	"interval_days" real,
	"help_profile" jsonb,
	"last_event_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mastery_learner_id_kn_id_pk" PRIMARY KEY("learner_id","kn_id")
);
--> statement-breakpoint
CREATE TABLE "graph"."frontier" (
	"learner_id" uuid NOT NULL,
	"contract_id" uuid NOT NULL,
	"kn_id" uuid NOT NULL,
	"score" real NOT NULL,
	"stretch" boolean DEFAULT false NOT NULL,
	"reason" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "frontier_learner_id_contract_id_kn_id_pk" PRIMARY KEY("learner_id","contract_id","kn_id")
);
--> statement-breakpoint
CREATE TABLE "graph"."projection_cursor" (
	"learner_id" uuid NOT NULL,
	"projector" text NOT NULL,
	"version" integer NOT NULL,
	"last_event_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projection_cursor_learner_id_projector_pk" PRIMARY KEY("learner_id","projector")
);
--> statement-breakpoint
-- competency_id stays until 0004 merges it into kn_ids; relax NOT NULL for new rows.
ALTER TABLE "learner"."assessment_evidence" ALTER COLUMN "competency_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "knowledge"."knowledge_edges" ADD COLUMN "t_valid" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "knowledge"."knowledge_edges" ADD COLUMN "t_invalid" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "learner"."assessment_evidence" ADD COLUMN "kn_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "learner"."assessment_evidence" ADD COLUMN "event_id" text;--> statement-breakpoint
ALTER TABLE "learner"."assessment_evidence" ADD COLUMN "moment_id" uuid;--> statement-breakpoint
ALTER TABLE "learner"."assessment_evidence" ADD COLUMN "thread_id" uuid;--> statement-breakpoint
ALTER TABLE "learner"."assessment_evidence" ADD COLUMN "item_hash" text;--> statement-breakpoint
ALTER TABLE "interaction"."events" ADD COLUMN "learner_id" uuid;--> statement-breakpoint
ALTER TABLE "interaction"."events" ADD COLUMN "thread_id" uuid;--> statement-breakpoint
ALTER TABLE "interaction"."events" ADD COLUMN "schema_version" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "knowledge"."prereq_closure" ADD CONSTRAINT "prereq_closure_descendant_knowledge_nodes_id_fk" FOREIGN KEY ("descendant") REFERENCES "knowledge"."knowledge_nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."prereq_closure" ADD CONSTRAINT "prereq_closure_ancestor_knowledge_nodes_id_fk" FOREIGN KEY ("ancestor") REFERENCES "knowledge"."knowledge_nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."prereq_closure" ADD CONSTRAINT "prereq_closure_version_curriculum_versions_version_fk" FOREIGN KEY ("version") REFERENCES "knowledge"."curriculum_versions"("version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."contract_scope" ADD CONSTRAINT "contract_scope_contract_id_learning_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "learner"."learning_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."contract_scope" ADD CONSTRAINT "contract_scope_kn_id_knowledge_nodes_id_fk" FOREIGN KEY ("kn_id") REFERENCES "knowledge"."knowledge_nodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."contract_scope" ADD CONSTRAINT "contract_scope_version_curriculum_versions_version_fk" FOREIGN KEY ("version") REFERENCES "knowledge"."curriculum_versions"("version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."section_objective_links" ADD CONSTRAINT "section_objective_links_document_id_source_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "knowledge"."source_documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."section_objective_links" ADD CONSTRAINT "section_objective_links_objective_id_learning_objectives_id_fk" FOREIGN KEY ("objective_id") REFERENCES "knowledge"."learning_objectives"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."mastery_migration_orphans" ADD CONSTRAINT "mastery_migration_orphans_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."moment_pins" ADD CONSTRAINT "moment_pins_source_event_id_events_id_fk" FOREIGN KEY ("source_event_id") REFERENCES "interaction"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."moment_pins" ADD CONSTRAINT "moment_pins_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."moment_pins" ADD CONSTRAINT "moment_pins_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."moment_pins" ADD CONSTRAINT "moment_pins_moment_id_moments_id_fk" FOREIGN KEY ("moment_id") REFERENCES "interaction"."moments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai"."invocations" ADD CONSTRAINT "invocations_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai"."invocations" ADD CONSTRAINT "invocations_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "interaction"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai"."invocations" ADD CONSTRAINT "invocations_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "interaction"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."mastery" ADD CONSTRAINT "mastery_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."mastery" ADD CONSTRAINT "mastery_kn_id_knowledge_nodes_id_fk" FOREIGN KEY ("kn_id") REFERENCES "knowledge"."knowledge_nodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."mastery" ADD CONSTRAINT "mastery_last_event_id_events_id_fk" FOREIGN KEY ("last_event_id") REFERENCES "interaction"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."frontier" ADD CONSTRAINT "frontier_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."frontier" ADD CONSTRAINT "frontier_contract_id_learning_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "learner"."learning_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."frontier" ADD CONSTRAINT "frontier_kn_id_knowledge_nodes_id_fk" FOREIGN KEY ("kn_id") REFERENCES "knowledge"."knowledge_nodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."projection_cursor" ADD CONSTRAINT "projection_cursor_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."projection_cursor" ADD CONSTRAINT "projection_cursor_last_event_id_events_id_fk" FOREIGN KEY ("last_event_id") REFERENCES "interaction"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "prereq_closure_descendant_depth_idx" ON "knowledge"."prereq_closure" USING btree ("descendant","depth");--> statement-breakpoint
CREATE INDEX "prereq_closure_ancestor_depth_idx" ON "knowledge"."prereq_closure" USING btree ("ancestor","depth");--> statement-breakpoint
CREATE INDEX "contract_scope_kn_id_idx" ON "knowledge"."contract_scope" USING btree ("kn_id");--> statement-breakpoint
CREATE INDEX "section_objective_links_objective_id_idx" ON "knowledge"."section_objective_links" USING btree ("objective_id");--> statement-breakpoint
CREATE UNIQUE INDEX "moment_pins_open_moment_idx" ON "interaction"."moment_pins" USING btree ("moment_id") WHERE unpinned_at IS NULL;--> statement-breakpoint
CREATE INDEX "moment_pins_learner_thread_open_idx" ON "interaction"."moment_pins" USING btree ("learner_id","thread_id") WHERE unpinned_at IS NULL;--> statement-breakpoint
CREATE INDEX "invocations_learner_id_created_at_idx" ON "ai"."invocations" USING btree ("learner_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "invocations_task_id_prompt_version_idx" ON "ai"."invocations" USING btree ("task_id","prompt_version");--> statement-breakpoint
CREATE INDEX "invocations_request_hash_idx" ON "ai"."invocations" USING btree ("request_hash");--> statement-breakpoint
CREATE INDEX "invocations_event_id_idx" ON "ai"."invocations" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "graph_mastery_learner_next_review_idx" ON "graph"."mastery" USING btree ("learner_id","next_review_at") WHERE next_review_at IS NOT NULL;--> statement-breakpoint
CREATE INDEX "graph_frontier_learner_contract_score_idx" ON "graph"."frontier" USING btree ("learner_id","contract_id","score" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "learner"."assessment_evidence" ADD CONSTRAINT "assessment_evidence_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "interaction"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."assessment_evidence" ADD CONSTRAINT "assessment_evidence_moment_id_moments_id_fk" FOREIGN KEY ("moment_id") REFERENCES "interaction"."moments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."assessment_evidence" ADD CONSTRAINT "assessment_evidence_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."events" ADD CONSTRAINT "events_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."events" ADD CONSTRAINT "events_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "knowledge_nodes_domain_gin_idx" ON "knowledge"."knowledge_nodes" USING gin ("domain");--> statement-breakpoint
CREATE INDEX "knowledge_nodes_type_idx" ON "knowledge"."knowledge_nodes" USING btree ("type");--> statement-breakpoint
CREATE INDEX "knowledge_edges_from_type_idx" ON "knowledge"."knowledge_edges" USING btree ("from_id","type") WHERE t_invalid IS NULL;--> statement-breakpoint
CREATE INDEX "knowledge_edges_to_type_idx" ON "knowledge"."knowledge_edges" USING btree ("to_id","type") WHERE t_invalid IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_evidence_event_id_idx" ON "learner"."assessment_evidence" USING btree ("event_id") WHERE event_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX "assessment_evidence_learner_thread_created_idx" ON "learner"."assessment_evidence" USING btree ("learner_id","thread_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "assessment_evidence_kn_ids_gin_idx" ON "learner"."assessment_evidence" USING gin ("kn_ids");--> statement-breakpoint
CREATE INDEX "events_learner_id_id_idx" ON "interaction"."events" USING btree ("learner_id","id");--> statement-breakpoint
CREATE INDEX "events_learner_id_type_id_idx" ON "interaction"."events" USING btree ("learner_id","type","id");
--> statement-breakpoint
-- graph.nodes / graph.edges (per-learner knowledge graph, R-10 section 4.1).
CREATE TABLE "graph"."nodes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"learner_id" uuid NOT NULL,
	"thread_id" uuid,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"state" text,
	"importance" real,
	"embedding" vector(1024),
	"origin" text NOT NULL,
	"confidence" real,
	"source_event_id" text NOT NULL,
	"ai_invocation_id" uuid,
	"t_valid" timestamp with time zone DEFAULT now() NOT NULL,
	"t_invalid" timestamp with time zone,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "graph_nodes_learner_id_id_unique" UNIQUE("learner_id","id")
);
--> statement-breakpoint
CREATE TABLE "graph"."edges" (
	"id" uuid PRIMARY KEY NOT NULL,
	"learner_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"from_id" uuid NOT NULL,
	"to_id" uuid,
	"to_kn_id" uuid,
	"weight" real,
	"polarity" text,
	"confidence" real,
	"origin" text NOT NULL,
	"source_event_id" text NOT NULL,
	"ai_invocation_id" uuid,
	"t_valid" timestamp with time zone DEFAULT now() NOT NULL,
	"t_invalid" timestamp with time zone,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "graph_edges_exactly_one_target" CHECK (num_nonnulls("graph"."edges"."to_id", "graph"."edges"."to_kn_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "graph"."nodes" ADD CONSTRAINT "nodes_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."nodes" ADD CONSTRAINT "nodes_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."nodes" ADD CONSTRAINT "nodes_source_event_id_events_id_fk" FOREIGN KEY ("source_event_id") REFERENCES "interaction"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."nodes" ADD CONSTRAINT "nodes_ai_invocation_id_invocations_id_fk" FOREIGN KEY ("ai_invocation_id") REFERENCES "ai"."invocations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."edges" ADD CONSTRAINT "edges_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."edges" ADD CONSTRAINT "edges_to_kn_id_knowledge_nodes_id_fk" FOREIGN KEY ("to_kn_id") REFERENCES "knowledge"."knowledge_nodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."edges" ADD CONSTRAINT "edges_source_event_id_events_id_fk" FOREIGN KEY ("source_event_id") REFERENCES "interaction"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."edges" ADD CONSTRAINT "edges_ai_invocation_id_invocations_id_fk" FOREIGN KEY ("ai_invocation_id") REFERENCES "ai"."invocations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."edges" ADD CONSTRAINT "graph_edges_from_fk" FOREIGN KEY ("learner_id","from_id") REFERENCES "graph"."nodes"("learner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."edges" ADD CONSTRAINT "graph_edges_to_fk" FOREIGN KEY ("learner_id","to_id") REFERENCES "graph"."nodes"("learner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "graph_nodes_learner_kind_recorded_idx" ON "graph"."nodes" USING btree ("learner_id","kind","recorded_at" DESC NULLS LAST) WHERE t_invalid IS NULL;--> statement-breakpoint
CREATE INDEX "graph_nodes_learner_thread_recorded_idx" ON "graph"."nodes" USING btree ("learner_id","thread_id","recorded_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "graph_nodes_source_event_id_idx" ON "graph"."nodes" USING btree ("source_event_id");--> statement-breakpoint
CREATE INDEX "graph_nodes_ai_invocation_id_idx" ON "graph"."nodes" USING btree ("ai_invocation_id");--> statement-breakpoint
CREATE INDEX "graph_edges_learner_from_kind_idx" ON "graph"."edges" USING btree ("learner_id","from_id","kind") WHERE t_invalid IS NULL;--> statement-breakpoint
CREATE INDEX "graph_edges_learner_to_kind_idx" ON "graph"."edges" USING btree ("learner_id","to_id","kind") WHERE t_invalid IS NULL;--> statement-breakpoint
CREATE INDEX "graph_edges_learner_to_kn_kind_idx" ON "graph"."edges" USING btree ("learner_id","to_kn_id","kind") WHERE t_invalid IS NULL;--> statement-breakpoint
CREATE INDEX "graph_edges_source_event_id_idx" ON "graph"."edges" USING btree ("source_event_id");
