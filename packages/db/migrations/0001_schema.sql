CREATE TYPE "interaction"."experiment_arm" AS ENUM('aporia', 'aporia-chat');--> statement-breakpoint
CREATE TYPE "interaction"."thread_mode" AS ENUM('learn', 'practice', 'studio', 'research', 'debug');--> statement-breakpoint
CREATE TYPE "interaction"."thread_state" AS ENUM('active', 'paused', 'closed', 'archived');--> statement-breakpoint
CREATE TYPE "security"."consent_kind" AS ENUM('data_for_evals', 'audio_retention_days', 'mcp_server', 'provider_without_zdr', 'debug_consent');--> statement-breakpoint
CREATE TABLE "knowledge"."source_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"license" text,
	"origin_url" text,
	"storage_ref" text,
	"hash" text,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge"."source_spans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"section_path" text[],
	"page" integer,
	"kind" text,
	"content" text NOT NULL,
	"tsv" "tsvector",
	"embedding" vector(1024),
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge"."knowledge_nodes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"summary" jsonb,
	"domain" text[],
	"origin" text,
	"verification" text,
	"cognitive_ops" text[],
	"representations" text[],
	"misconceptions" jsonb,
	"created_by" uuid
);
--> statement-breakpoint
CREATE TABLE "knowledge"."knowledge_edges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"from_id" uuid NOT NULL,
	"to_id" uuid NOT NULL,
	"type" text NOT NULL,
	"weight" real,
	"origin" text,
	"source_span_id" uuid
);
--> statement-breakpoint
CREATE TABLE "knowledge"."node_sources" (
	"node_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"span_id" uuid NOT NULL,
	"section" text[],
	"page" integer,
	CONSTRAINT "node_sources_node_id_span_id_pk" PRIMARY KEY("node_id","span_id")
);
--> statement-breakpoint
CREATE TABLE "knowledge"."learning_objectives" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"node_id" uuid NOT NULL,
	"statement" text NOT NULL,
	"requires" text[],
	"competencies" text[],
	"evidence_required" jsonb,
	"depth_branch" boolean DEFAULT false NOT NULL,
	"mandatory" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner"."learners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"profile" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "learners_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "learner"."learning_contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"objective" text NOT NULL,
	"document_ids" text[],
	"mandatory_objectives" text[],
	"branches" text[],
	"final_eval" jsonb,
	"close_condition" jsonb,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner"."learner_competencies" (
	"learner_id" uuid NOT NULL,
	"competency_id" text NOT NULL,
	"state" text NOT NULL,
	"estimate" real,
	"uncertainty" real,
	"next_review_at" timestamp with time zone,
	"help_profile" jsonb,
	"self_report" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learner_competencies_learner_id_competency_id_pk" PRIMARY KEY("learner_id","competency_id")
);
--> statement-breakpoint
CREATE TABLE "learner"."kcs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"p_mastery" real,
	"evidence_ids" uuid[],
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner"."learning_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"activity_id" uuid NOT NULL,
	"phase" text,
	"response" jsonb,
	"duration_ms" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner"."assessment_evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"competency_id" text NOT NULL,
	"activity_id" uuid,
	"session_id" uuid,
	"kind" text NOT NULL,
	"outcome" text,
	"weight" real,
	"confidence" real,
	"help_level" integer,
	"verifier" jsonb,
	"interpretation" jsonb,
	"response" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner"."coverage_ledger" (
	"learner_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"section_path" text[] NOT NULL,
	"introduced_at" timestamp with time zone,
	"practiced_at" timestamp with time zone,
	"demonstrated_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "coverage_ledger_learner_id_document_id_section_path_pk" PRIMARY KEY("learner_id","document_id","section_path")
);
--> statement-breakpoint
CREATE TABLE "project"."projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"mode" text NOT NULL,
	"autonomy" text,
	"title" text NOT NULL,
	"brief" jsonb,
	"privacy" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project"."graph_nodes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"thread_id" uuid,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"body" jsonb,
	"provenance" jsonb,
	"state" text NOT NULL,
	"created_in" jsonb,
	"importance" real,
	"embedding" vector(1024),
	"t_valid" timestamp with time zone DEFAULT now() NOT NULL,
	"t_invalid" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project"."graph_edges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"from_id" uuid NOT NULL,
	"to_id" uuid NOT NULL,
	"type" text NOT NULL,
	"weight" real,
	"t_valid" timestamp with time zone DEFAULT now() NOT NULL,
	"t_invalid" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "project"."claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"node_id" uuid NOT NULL,
	"statement" text NOT NULL,
	"falsifier" text,
	"status" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project"."protocol_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"experiment_id" uuid NOT NULL,
	"content" jsonb NOT NULL,
	"frozen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project"."experiments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"node_id" uuid NOT NULL,
	"protocol_snapshot_id" uuid,
	"env" jsonb,
	"inputs_ref" text,
	"outputs_ref" text,
	"status" text NOT NULL,
	"negative" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project"."artifacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"node_id" uuid,
	"kind" text NOT NULL,
	"current_version_id" uuid
);
--> statement-breakpoint
CREATE TABLE "project"."artifact_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"artifact_id" uuid NOT NULL,
	"storage_ref" text NOT NULL,
	"hash" text NOT NULL,
	"generated_from" text[],
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project"."objections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"perspective" text NOT NULL,
	"text" text NOT NULL,
	"response" jsonb,
	"status" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project"."deliverables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"type" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"storage_ref" text,
	"generated_from" text[]
);
--> statement-breakpoint
CREATE TABLE "interaction"."threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"mode" "interaction"."thread_mode" NOT NULL,
	"state" "interaction"."thread_state" DEFAULT 'active' NOT NULL,
	"contract_id" uuid,
	"root_goal_node_id" uuid,
	"last_moment_id" uuid,
	"experiment_arm" "interaction"."experiment_arm",
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interaction"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"project_id" uuid,
	"contract_id" uuid,
	"mode" text NOT NULL,
	"autonomy" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"summary" jsonb
);
--> statement-breakpoint
CREATE TABLE "interaction"."events" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"ts" timestamp with time zone DEFAULT now() NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"causation_id" text
);
--> statement-breakpoint
CREATE TABLE "interaction"."activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"objective_id" uuid,
	"moment_id" uuid,
	"schema" jsonb NOT NULL,
	"strategy" text,
	"phase" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interaction"."decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"activity_id" uuid,
	"decision" jsonb NOT NULL,
	"policies_applied" text[],
	"rejected" jsonb,
	"model" text,
	"cost" real
);
--> statement-breakpoint
CREATE TABLE "interaction"."tool_executions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"capability_id" text NOT NULL,
	"version" text,
	"inputs_ref" text,
	"outputs_ref" text,
	"env" jsonb,
	"duration_ms" integer,
	"cost" real,
	"status" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interaction"."jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"owner_id" uuid NOT NULL,
	"status" text NOT NULL,
	"progress" real,
	"budget" jsonb,
	"spent" jsonb,
	"result_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interaction"."moments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"parent_moment_id" uuid,
	"turn_event_id" text NOT NULL,
	"fig_number" integer NOT NULL,
	"title" text NOT NULL,
	"spec" jsonb NOT NULL,
	"user_params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"thumb_ref" text,
	"pinned_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "moments_thread_fig_unique" UNIQUE("thread_id","fig_number")
);
--> statement-breakpoint
CREATE TABLE "interaction"."reflections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"from_event_id" text,
	"to_event_id" text,
	"summary" text NOT NULL,
	"pointers" uuid[],
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interaction"."annotations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"moment_id" uuid NOT NULL,
	"layer" jsonb NOT NULL,
	"author" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "security"."provider_credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"encrypted_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_validated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "security"."permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"project_id" uuid,
	"capability_id" text NOT NULL,
	"scope" jsonb,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "security"."companion_devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"public_key" text NOT NULL,
	"last_seen_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "security"."consents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"kind" "security"."consent_kind" NOT NULL,
	"scope" jsonb,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "knowledge"."source_spans" ADD CONSTRAINT "source_spans_document_id_source_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "knowledge"."source_documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."knowledge_edges" ADD CONSTRAINT "knowledge_edges_from_id_knowledge_nodes_id_fk" FOREIGN KEY ("from_id") REFERENCES "knowledge"."knowledge_nodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."knowledge_edges" ADD CONSTRAINT "knowledge_edges_to_id_knowledge_nodes_id_fk" FOREIGN KEY ("to_id") REFERENCES "knowledge"."knowledge_nodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."knowledge_edges" ADD CONSTRAINT "knowledge_edges_source_span_id_source_spans_id_fk" FOREIGN KEY ("source_span_id") REFERENCES "knowledge"."source_spans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."node_sources" ADD CONSTRAINT "node_sources_node_id_knowledge_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "knowledge"."knowledge_nodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."node_sources" ADD CONSTRAINT "node_sources_document_id_source_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "knowledge"."source_documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."node_sources" ADD CONSTRAINT "node_sources_span_id_source_spans_id_fk" FOREIGN KEY ("span_id") REFERENCES "knowledge"."source_spans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."learning_objectives" ADD CONSTRAINT "learning_objectives_node_id_knowledge_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "knowledge"."knowledge_nodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."learning_contracts" ADD CONSTRAINT "learning_contracts_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."learner_competencies" ADD CONSTRAINT "learner_competencies_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."kcs" ADD CONSTRAINT "kcs_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."learning_attempts" ADD CONSTRAINT "learning_attempts_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."learning_attempts" ADD CONSTRAINT "learning_attempts_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "interaction"."activities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."assessment_evidence" ADD CONSTRAINT "assessment_evidence_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."assessment_evidence" ADD CONSTRAINT "assessment_evidence_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "interaction"."activities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."assessment_evidence" ADD CONSTRAINT "assessment_evidence_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "interaction"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."coverage_ledger" ADD CONSTRAINT "coverage_ledger_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."coverage_ledger" ADD CONSTRAINT "coverage_ledger_document_id_source_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "knowledge"."source_documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."graph_nodes" ADD CONSTRAINT "graph_nodes_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."graph_nodes" ADD CONSTRAINT "graph_nodes_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "project"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."graph_nodes" ADD CONSTRAINT "graph_nodes_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."graph_edges" ADD CONSTRAINT "graph_edges_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "project"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."graph_edges" ADD CONSTRAINT "graph_edges_from_id_graph_nodes_id_fk" FOREIGN KEY ("from_id") REFERENCES "project"."graph_nodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."graph_edges" ADD CONSTRAINT "graph_edges_to_id_graph_nodes_id_fk" FOREIGN KEY ("to_id") REFERENCES "project"."graph_nodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."claims" ADD CONSTRAINT "claims_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "project"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."claims" ADD CONSTRAINT "claims_node_id_graph_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "project"."graph_nodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."experiments" ADD CONSTRAINT "experiments_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "project"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."experiments" ADD CONSTRAINT "experiments_node_id_graph_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "project"."graph_nodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."experiments" ADD CONSTRAINT "experiments_protocol_snapshot_id_protocol_snapshots_id_fk" FOREIGN KEY ("protocol_snapshot_id") REFERENCES "project"."protocol_snapshots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."artifacts" ADD CONSTRAINT "artifacts_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "project"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."artifacts" ADD CONSTRAINT "artifacts_node_id_graph_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "project"."graph_nodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."artifact_versions" ADD CONSTRAINT "artifact_versions_artifact_id_artifacts_id_fk" FOREIGN KEY ("artifact_id") REFERENCES "project"."artifacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."objections" ADD CONSTRAINT "objections_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "project"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project"."deliverables" ADD CONSTRAINT "deliverables_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "project"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."threads" ADD CONSTRAINT "threads_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."threads" ADD CONSTRAINT "threads_contract_id_learning_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "learner"."learning_contracts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."sessions" ADD CONSTRAINT "sessions_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."sessions" ADD CONSTRAINT "sessions_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."sessions" ADD CONSTRAINT "sessions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "project"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."sessions" ADD CONSTRAINT "sessions_contract_id_learning_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "learner"."learning_contracts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."events" ADD CONSTRAINT "events_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "interaction"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."events" ADD CONSTRAINT "events_causation_id_events_id_fk" FOREIGN KEY ("causation_id") REFERENCES "interaction"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."activities" ADD CONSTRAINT "activities_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "interaction"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."activities" ADD CONSTRAINT "activities_objective_id_learning_objectives_id_fk" FOREIGN KEY ("objective_id") REFERENCES "knowledge"."learning_objectives"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."activities" ADD CONSTRAINT "activities_moment_id_moments_id_fk" FOREIGN KEY ("moment_id") REFERENCES "interaction"."moments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."decisions" ADD CONSTRAINT "decisions_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "interaction"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."decisions" ADD CONSTRAINT "decisions_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "interaction"."activities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."tool_executions" ADD CONSTRAINT "tool_executions_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "interaction"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."moments" ADD CONSTRAINT "moments_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."moments" ADD CONSTRAINT "moments_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "interaction"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."moments" ADD CONSTRAINT "moments_parent_moment_id_moments_id_fk" FOREIGN KEY ("parent_moment_id") REFERENCES "interaction"."moments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."moments" ADD CONSTRAINT "moments_turn_event_id_events_id_fk" FOREIGN KEY ("turn_event_id") REFERENCES "interaction"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."reflections" ADD CONSTRAINT "reflections_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "interaction"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."reflections" ADD CONSTRAINT "reflections_from_event_id_events_id_fk" FOREIGN KEY ("from_event_id") REFERENCES "interaction"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."reflections" ADD CONSTRAINT "reflections_to_event_id_events_id_fk" FOREIGN KEY ("to_event_id") REFERENCES "interaction"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."annotations" ADD CONSTRAINT "annotations_moment_id_moments_id_fk" FOREIGN KEY ("moment_id") REFERENCES "interaction"."moments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "security"."permissions" ADD CONSTRAINT "permissions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "project"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "security"."consents" ADD CONSTRAINT "consents_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;