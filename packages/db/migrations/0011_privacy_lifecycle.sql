CREATE TABLE "security"."consent_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"granted" boolean NOT NULL,
	"policy_version" integer NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consent_events_purpose_check" CHECK (purpose in ('trace_content', 'training_eval_use', 'product_email', 'voice_audio_retention')),
	CONSTRAINT "consent_events_version_check" CHECK ("security"."consent_events"."policy_version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "security"."data_exports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text NOT NULL,
	"job_id" uuid,
	"progress" double precision,
	"format" text DEFAULT 'aporia-export/v1' NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"blob_key" text,
	"size_bytes" bigint,
	"sha256" text,
	"token_hash" text,
	"token_expires_at" timestamp with time zone,
	"token_used_at" timestamp with time zone,
	CONSTRAINT "data_exports_status_check" CHECK (status in ('queued', 'running', 'ready', 'failed', 'expired'))
);
--> statement-breakpoint
CREATE TABLE "security"."erasures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"target_id" uuid,
	"scope" text NOT NULL,
	"scope_hash" text NOT NULL,
	"status" text NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"grace_until" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"report" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "erasures_scope_check" CHECK (scope in ('account', 'thread')),
	CONSTRAINT "erasures_status_check" CHECK (status in ('pending', 'completed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "security"."rate_limit_buckets" (
	"key" text PRIMARY KEY NOT NULL,
	"tokens" double precision NOT NULL,
	"updated_at_ms" bigint NOT NULL
);
--> statement-breakpoint
CREATE INDEX "consent_events_user_purpose_idx" ON "security"."consent_events" USING btree ("user_id","purpose","recorded_at");--> statement-breakpoint
CREATE UNIQUE INDEX "data_exports_one_open_per_user_idx" ON "security"."data_exports" USING btree ("user_id") WHERE "security"."data_exports"."status" in ('queued', 'running');--> statement-breakpoint
CREATE INDEX "data_exports_user_requested_idx" ON "security"."data_exports" USING btree ("user_id","requested_at");--> statement-breakpoint
CREATE INDEX "data_exports_expiry_idx" ON "security"."data_exports" USING btree ("expires_at") WHERE "security"."data_exports"."status" = 'ready';--> statement-breakpoint
CREATE UNIQUE INDEX "erasures_one_pending_account_idx" ON "security"."erasures" USING btree ("user_id") WHERE "security"."erasures"."status" = 'pending' and "security"."erasures"."scope" = 'account';--> statement-breakpoint
CREATE INDEX "erasures_due_idx" ON "security"."erasures" USING btree ("grace_until") WHERE "security"."erasures"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "rate_limit_buckets_updated_idx" ON "security"."rate_limit_buckets" USING btree ("updated_at_ms");--> statement-breakpoint
SELECT security.apply_rls('security.consent_events', 'user_id = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('security.data_exports', 'user_id = security.current_user_id()');--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON security.consent_events, security.data_exports, security.erasures, security.rate_limit_buckets TO aporia_app;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aporia_eraser') THEN
    CREATE ROLE aporia_eraser NOLOGIN NOBYPASSRLS;
  END IF;
END
$$;--> statement-breakpoint
GRANT USAGE ON SCHEMA interaction, security TO aporia_eraser;--> statement-breakpoint
GRANT SELECT, UPDATE ON interaction.threads TO aporia_eraser;--> statement-breakpoint
GRANT SELECT, DELETE ON interaction.events, interaction.moments TO aporia_eraser;--> statement-breakpoint
-- The eraser role sees and deletes only the learner named by a transaction-local setting that the erase function
-- sets itself. These policies apply TO aporia_eraser only, so other roles keep the tenant_isolation policies alone.
CREATE OR REPLACE FUNCTION security.erase_target_learner() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.erase_learner_id', true), '')::uuid
$$;--> statement-breakpoint
CREATE POLICY erase_scope_threads ON interaction.threads FOR SELECT TO aporia_eraser
  USING (learner_id = security.erase_target_learner());--> statement-breakpoint
CREATE POLICY erase_scope_threads_update ON interaction.threads FOR UPDATE TO aporia_eraser
  USING (learner_id = security.erase_target_learner())
  WITH CHECK (learner_id = security.erase_target_learner());--> statement-breakpoint
CREATE POLICY erase_scope_moments ON interaction.moments FOR DELETE TO aporia_eraser
  USING (thread_id IN (SELECT id FROM interaction.threads WHERE learner_id = security.erase_target_learner()));--> statement-breakpoint
CREATE POLICY erase_scope_events ON interaction.events FOR DELETE TO aporia_eraser
  USING (learner_id = security.erase_target_learner());--> statement-breakpoint
-- ADR-025: only the eraser role may DELETE from append-only tables, and only inside the erase function below.
-- UPDATE and TRUNCATE stay rejected for everyone.
CREATE OR REPLACE FUNCTION security.reject_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_user = 'aporia_eraser' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'table %.% is append-only', TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION security.erase_learner_append_only(p_learner_id uuid) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  removed bigint := 0;
  part bigint;
BEGIN
  -- Only the learner the caller is scoped to (withLearnerScope) may be erased; without this aporia_app could erase
  -- any learner through EXECUTE.
  IF p_learner_id IS NULL OR p_learner_id IS DISTINCT FROM security.current_learner_id() THEN
    RAISE EXCEPTION 'erase_learner_append_only: caller learner scope does not match' USING ERRCODE = '42501';
  END IF;
  PERFORM set_config('app.erase_learner_id', p_learner_id::text, true);
  -- threads.last_moment_id is a deferred FK to moments; clear it before the moments go.
  UPDATE interaction.threads SET last_moment_id = NULL
    WHERE learner_id = p_learner_id AND last_moment_id IS NOT NULL;
  DELETE FROM interaction.moments
    WHERE thread_id IN (SELECT id FROM interaction.threads WHERE learner_id = p_learner_id);
  GET DIAGNOSTICS part = ROW_COUNT;
  removed := removed + part;
  DELETE FROM interaction.events WHERE learner_id = p_learner_id;
  GET DIAGNOSTICS part = ROW_COUNT;
  RETURN removed + part;
END;
$$;--> statement-breakpoint
ALTER FUNCTION security.erase_learner_append_only(uuid) OWNER TO aporia_eraser;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION security.erase_learner_append_only(uuid) TO aporia_app;
--> statement-breakpoint
-- Retention purge of ai.invocations (ADR-027: metrics-only traces kept 180 days; ADR-025 §3). The scheduled job runs
-- without a learner scope and ai.invocations is FORCE RLS, so the purge is privileged like interaction.claim_jobs: the
-- function owner must BYPASS RLS. Rows still cited by graph.nodes or graph.edges (no-action FKs) are kept, because they
-- are the provenance of live graph nodes.
CREATE OR REPLACE FUNCTION security.purge_ai_invocations_before(p_cutoff timestamptz) RETURNS bigint
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, ai, graph SET row_security = off AS $$
  WITH removed AS (
    DELETE FROM ai.invocations i
    WHERE i.created_at < p_cutoff
      AND NOT EXISTS (SELECT 1 FROM graph.nodes n WHERE n.ai_invocation_id = i.id)
      AND NOT EXISTS (SELECT 1 FROM graph.edges e WHERE e.ai_invocation_id = i.id)
    RETURNING 1
  )
  SELECT count(*) FROM removed
$$;--> statement-breakpoint
-- Ready exports past expires_at (ADR-041 §1, lazy expiry made periodic). Lists only: the caller deletes the blob and marks
-- the row expired through the owner-scoped repository. Cross-owner read, so privileged in the same way.
CREATE OR REPLACE FUNCTION security.list_expired_exports(p_now timestamptz, p_limit integer)
RETURNS TABLE (export_id uuid, owner_id uuid, blob_key text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, security SET row_security = off AS $$
  SELECT d.id, d.user_id, d.blob_key
  FROM security.data_exports d
  WHERE d.status = 'ready' AND d.expires_at IS NOT NULL AND d.expires_at <= p_now
  ORDER BY d.expires_at
  LIMIT p_limit
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION security.purge_ai_invocations_before(timestamptz) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION security.list_expired_exports(timestamptz, integer) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION security.purge_ai_invocations_before(timestamptz) TO aporia_app;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION security.list_expired_exports(timestamptz, integer) TO aporia_app;--> statement-breakpoint
-- Account-scoped project erasure (TODO 3). Removes the append-only project rows (artifact_versions, protocol_snapshots)
-- of one user. The account purge runs it before the owned project rows are deleted, because artifact_versions.artifact_id
-- and experiments.protocol_snapshot_id are immediate foreign keys.
GRANT USAGE ON SCHEMA project TO aporia_eraser;--> statement-breakpoint
-- graph_nodes: the tenant policy on project.experiments (0002) reads it, and the eraser role is subject to RLS.
GRANT SELECT ON project.projects, project.artifacts, project.experiments, project.graph_nodes, project.artifact_versions, project.protocol_snapshots TO aporia_eraser;--> statement-breakpoint
GRANT UPDATE ON project.experiments TO aporia_eraser;--> statement-breakpoint
GRANT DELETE ON project.artifact_versions, project.protocol_snapshots TO aporia_eraser;--> statement-breakpoint
CREATE OR REPLACE FUNCTION security.erase_target_user() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.erase_user_id', true), '')::uuid
$$;--> statement-breakpoint
CREATE POLICY erase_scope_projects ON project.projects FOR SELECT TO aporia_eraser
  USING (owner_id = security.erase_target_user());--> statement-breakpoint
CREATE POLICY erase_scope_artifacts ON project.artifacts FOR SELECT TO aporia_eraser
  USING (project_id IN (SELECT id FROM project.projects WHERE owner_id = security.erase_target_user()));--> statement-breakpoint
CREATE POLICY erase_scope_experiments ON project.experiments FOR SELECT TO aporia_eraser
  USING (project_id IN (SELECT id FROM project.projects WHERE owner_id = security.erase_target_user()));--> statement-breakpoint
CREATE POLICY erase_scope_experiments_update ON project.experiments FOR UPDATE TO aporia_eraser
  USING (project_id IN (SELECT id FROM project.projects WHERE owner_id = security.erase_target_user()))
  WITH CHECK (project_id IN (SELECT id FROM project.projects WHERE owner_id = security.erase_target_user()));--> statement-breakpoint
CREATE POLICY erase_scope_artifact_versions ON project.artifact_versions FOR SELECT TO aporia_eraser
  USING (artifact_id IN (SELECT id FROM project.artifacts WHERE project_id IN (SELECT id FROM project.projects WHERE owner_id = security.erase_target_user())));--> statement-breakpoint
CREATE POLICY erase_scope_artifact_versions_delete ON project.artifact_versions FOR DELETE TO aporia_eraser
  USING (artifact_id IN (SELECT id FROM project.artifacts WHERE project_id IN (SELECT id FROM project.projects WHERE owner_id = security.erase_target_user())));--> statement-breakpoint
CREATE POLICY erase_scope_protocol_snapshots ON project.protocol_snapshots FOR SELECT TO aporia_eraser
  USING (experiment_id IN (SELECT id FROM project.experiments WHERE project_id IN (SELECT id FROM project.projects WHERE owner_id = security.erase_target_user())));--> statement-breakpoint
CREATE POLICY erase_scope_protocol_snapshots_delete ON project.protocol_snapshots FOR DELETE TO aporia_eraser
  USING (experiment_id IN (SELECT id FROM project.experiments WHERE project_id IN (SELECT id FROM project.projects WHERE owner_id = security.erase_target_user())));--> statement-breakpoint
CREATE OR REPLACE FUNCTION security.erase_user_project_append_only(p_user_id uuid)
  RETURNS TABLE (artifact_versions bigint, protocol_snapshots bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  removed_versions bigint := 0;
  removed_snapshots bigint := 0;
BEGIN
  -- Same scope rule as erase_learner_append_only: only the user the caller is scoped to may be erased.
  IF p_user_id IS NULL OR p_user_id IS DISTINCT FROM security.current_user_id() THEN
    RAISE EXCEPTION 'erase_user_project_append_only: caller user scope does not match' USING ERRCODE = '42501';
  END IF;
  PERFORM set_config('app.erase_user_id', p_user_id::text, true);
  -- experiments.protocol_snapshot_id is an immediate foreign key; clear it before the snapshots go.
  UPDATE project.experiments SET protocol_snapshot_id = NULL
    WHERE protocol_snapshot_id IS NOT NULL
      AND project_id IN (SELECT id FROM project.projects WHERE owner_id = p_user_id);
  DELETE FROM project.protocol_snapshots
    WHERE experiment_id IN (
      SELECT id FROM project.experiments
        WHERE project_id IN (SELECT id FROM project.projects WHERE owner_id = p_user_id));
  GET DIAGNOSTICS removed_snapshots = ROW_COUNT;
  -- artifacts.current_version_id is a deferred foreign key, and the owned artifacts are deleted later in the same transaction.
  DELETE FROM project.artifact_versions
    WHERE artifact_id IN (
      SELECT id FROM project.artifacts
        WHERE project_id IN (SELECT id FROM project.projects WHERE owner_id = p_user_id));
  GET DIAGNOSTICS removed_versions = ROW_COUNT;
  RETURN QUERY SELECT removed_versions, removed_snapshots;
END;
$$;--> statement-breakpoint
ALTER FUNCTION security.erase_user_project_append_only(uuid) OWNER TO aporia_eraser;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION security.erase_user_project_append_only(uuid) TO aporia_app;
-- Thread-scoped erasure (ADR-025, privacy thread erasure). Removes the events and moments of one thread and nothing else.
-- The thread purge (thread-erasure-purge.ts) first removes the thread's derived rows, then calls these functions, then
-- deletes the thread's sessions and the thread row. Same scope guard as the account functions: only the learner the
-- caller is scoped to may be erased.
GRANT SELECT ON interaction.sessions TO aporia_eraser;--> statement-breakpoint
CREATE OR REPLACE FUNCTION security.erase_thread_append_only(p_learner_id uuid, p_thread_id uuid)
  RETURNS TABLE (moments_erased bigint, events_erased bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  moment_count bigint := 0;
  event_count bigint := 0;
BEGIN
  IF p_learner_id IS NULL OR p_learner_id IS DISTINCT FROM security.current_learner_id() THEN
    RAISE EXCEPTION 'erase_thread_append_only: caller learner scope does not match' USING ERRCODE = '42501';
  END IF;
  PERFORM set_config('app.erase_learner_id', p_learner_id::text, true);
  -- threads.last_moment_id is a deferred foreign key to moments; clear it before the moments go.
  UPDATE interaction.threads SET last_moment_id = NULL
    WHERE id = p_thread_id AND learner_id = p_learner_id AND last_moment_id IS NOT NULL;
  -- Moments first: moments.turn_event_id references events.
  DELETE FROM interaction.moments
    WHERE thread_id IN (SELECT id FROM interaction.threads WHERE id = p_thread_id AND learner_id = p_learner_id);
  GET DIAGNOSTICS moment_count = ROW_COUNT;
  DELETE FROM interaction.events
    WHERE learner_id = p_learner_id
      AND (thread_id = p_thread_id
        OR session_id IN (SELECT id FROM interaction.sessions WHERE thread_id = p_thread_id AND learner_id = p_learner_id));
  GET DIAGNOSTICS event_count = ROW_COUNT;
  RETURN QUERY SELECT moment_count, event_count;
END;
$$;--> statement-breakpoint
-- Review answers of one thread's review items. The caller reads the item ids (aporia_app sees review_items); this role has
-- no grant on that table. The body is plpgsql so it can name interaction.review_answers, which 0014 creates after this file.
CREATE OR REPLACE FUNCTION security.erase_thread_review_answers(p_learner_id uuid, p_item_ids uuid[]) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  removed bigint;
BEGIN
  IF p_learner_id IS NULL OR p_learner_id IS DISTINCT FROM security.current_learner_id() THEN
    RAISE EXCEPTION 'erase_thread_review_answers: caller learner scope does not match' USING ERRCODE = '42501';
  END IF;
  PERFORM set_config('app.erase_learner_id', p_learner_id::text, true);
  DELETE FROM interaction.review_answers WHERE learner_id = p_learner_id AND item_id = ANY (p_item_ids);
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$$;--> statement-breakpoint
ALTER FUNCTION security.erase_thread_append_only(uuid, uuid) OWNER TO aporia_eraser;--> statement-breakpoint
ALTER FUNCTION security.erase_thread_review_answers(uuid, uuid[]) OWNER TO aporia_eraser;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION security.erase_thread_append_only(uuid, uuid) TO aporia_app;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION security.erase_thread_review_answers(uuid, uuid[]) TO aporia_app;
