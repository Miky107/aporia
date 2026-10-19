-- Hand-written hardening: RLS helpers, append-only guards, deferred cyclic FKs, indexes, HNSW,
-- app role grants and the rebuild_projections stub. Statements are separated by statement-breakpoint.

-- Session context (set with set_config(..., true) inside a transaction).
CREATE OR REPLACE FUNCTION security.current_learner_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.learner_id', true), '')::uuid
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION security.current_user_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::uuid
$$;--> statement-breakpoint

-- Append-only guard: rejects UPDATE/DELETE per row and TRUNCATE per statement.
CREATE OR REPLACE FUNCTION security.reject_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'table %.% is append-only', TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;--> statement-breakpoint

-- Enables and forces RLS on a table and installs one tenant_isolation policy.
-- check_pred defaults to using_pred.
CREATE OR REPLACE FUNCTION security.apply_rls(
  target regclass,
  using_pred text,
  check_pred text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', target);
  EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', target);
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = target AND polname = 'tenant_isolation') THEN
    EXECUTE format('DROP POLICY tenant_isolation ON %s', target);
  END IF;
  EXECUTE format(
    'CREATE POLICY tenant_isolation ON %s USING (%s) WITH CHECK (%s)',
    target,
    using_pred,
    COALESCE(check_pred, using_pred)
  );
END;
$$;--> statement-breakpoint

-- Append-only triggers (ADR-018 amendment and SPEC-14 rules).
CREATE TRIGGER events_append_only BEFORE UPDATE OR DELETE ON interaction.events
  FOR EACH ROW EXECUTE FUNCTION security.reject_mutation();--> statement-breakpoint
CREATE TRIGGER events_no_truncate BEFORE TRUNCATE ON interaction.events
  FOR EACH STATEMENT EXECUTE FUNCTION security.reject_mutation();--> statement-breakpoint
CREATE TRIGGER moments_append_only BEFORE UPDATE OR DELETE ON interaction.moments
  FOR EACH ROW EXECUTE FUNCTION security.reject_mutation();--> statement-breakpoint
CREATE TRIGGER moments_no_truncate BEFORE TRUNCATE ON interaction.moments
  FOR EACH STATEMENT EXECUTE FUNCTION security.reject_mutation();--> statement-breakpoint
CREATE TRIGGER protocol_snapshots_append_only BEFORE UPDATE OR DELETE ON project.protocol_snapshots
  FOR EACH ROW EXECUTE FUNCTION security.reject_mutation();--> statement-breakpoint
CREATE TRIGGER protocol_snapshots_no_truncate BEFORE TRUNCATE ON project.protocol_snapshots
  FOR EACH STATEMENT EXECUTE FUNCTION security.reject_mutation();--> statement-breakpoint
CREATE TRIGGER artifact_versions_append_only BEFORE UPDATE OR DELETE ON project.artifact_versions
  FOR EACH ROW EXECUTE FUNCTION security.reject_mutation();--> statement-breakpoint
CREATE TRIGGER artifact_versions_no_truncate BEFORE TRUNCATE ON project.artifact_versions
  FOR EACH STATEMENT EXECUTE FUNCTION security.reject_mutation();--> statement-breakpoint

-- Deferrable foreign keys for references that would otherwise form import/table cycles.
ALTER TABLE project.protocol_snapshots ADD CONSTRAINT protocol_snapshots_experiment_id_fk
  FOREIGN KEY (experiment_id) REFERENCES project.experiments(id) DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE project.artifacts ADD CONSTRAINT artifacts_current_version_id_fk
  FOREIGN KEY (current_version_id) REFERENCES project.artifact_versions(id) DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE interaction.threads ADD CONSTRAINT threads_last_moment_id_fk
  FOREIGN KEY (last_moment_id) REFERENCES interaction.moments(id) DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE interaction.threads ADD CONSTRAINT threads_root_goal_node_id_fk
  FOREIGN KEY (root_goal_node_id) REFERENCES project.graph_nodes(id) DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint

-- Indexes from SPEC-14 and the ADR-018 amendment.
CREATE INDEX events_session_id_id_idx ON interaction.events (session_id, id);--> statement-breakpoint
CREATE INDEX moments_session_id_created_at_idx ON interaction.moments (session_id, created_at);--> statement-breakpoint
CREATE INDEX graph_edges_project_id_from_id_idx ON project.graph_edges (project_id, from_id);--> statement-breakpoint
CREATE INDEX graph_edges_project_id_to_id_idx ON project.graph_edges (project_id, to_id);--> statement-breakpoint
CREATE INDEX source_spans_tsv_gin_idx ON knowledge.source_spans USING gin (tsv);--> statement-breakpoint
CREATE INDEX source_spans_embedding_hnsw_idx ON knowledge.source_spans
  USING hnsw (embedding vector_cosine_ops);--> statement-breakpoint
CREATE INDEX graph_nodes_embedding_hnsw_idx ON project.graph_nodes
  USING hnsw (embedding vector_cosine_ops);--> statement-breakpoint

-- Row-level security. Direct owners first, then children that delegate to their parent through a subquery.
SELECT security.apply_rls('learner.learners', 'user_id = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('knowledge.source_documents', 'owner_id = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('knowledge.knowledge_nodes',
  'created_by IS NULL OR created_by = security.current_user_id()',
  'created_by = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('project.projects', 'owner_id = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('interaction.jobs', 'owner_id = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('security.provider_credentials', 'user_id = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('security.permissions', 'user_id = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('security.companion_devices', 'user_id = security.current_user_id()');--> statement-breakpoint

SELECT security.apply_rls('learner.learning_contracts', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('learner.learner_competencies', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('learner.assessment_evidence', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('learner.learning_attempts', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('learner.coverage_ledger', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('learner.kcs', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('interaction.threads', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('interaction.sessions', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('project.graph_nodes', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('security.consents', 'learner_id = security.current_learner_id()');--> statement-breakpoint

SELECT security.apply_rls('knowledge.source_spans', 'document_id IN (SELECT id FROM knowledge.source_documents)');--> statement-breakpoint
SELECT security.apply_rls('knowledge.node_sources', 'node_id IN (SELECT id FROM knowledge.knowledge_nodes)');--> statement-breakpoint
SELECT security.apply_rls('knowledge.knowledge_edges', 'from_id IN (SELECT id FROM knowledge.knowledge_nodes)');--> statement-breakpoint
SELECT security.apply_rls('knowledge.learning_objectives', 'node_id IN (SELECT id FROM knowledge.knowledge_nodes)');--> statement-breakpoint
SELECT security.apply_rls('project.graph_edges', 'from_id IN (SELECT id FROM project.graph_nodes)');--> statement-breakpoint
SELECT security.apply_rls('project.claims', 'node_id IN (SELECT id FROM project.graph_nodes)');--> statement-breakpoint
SELECT security.apply_rls('project.experiments', 'node_id IN (SELECT id FROM project.graph_nodes)');--> statement-breakpoint
SELECT security.apply_rls('project.protocol_snapshots', 'experiment_id IN (SELECT id FROM project.experiments)');--> statement-breakpoint
SELECT security.apply_rls('project.artifacts', 'project_id IN (SELECT id FROM project.projects)');--> statement-breakpoint
SELECT security.apply_rls('project.artifact_versions', 'artifact_id IN (SELECT id FROM project.artifacts)');--> statement-breakpoint
SELECT security.apply_rls('project.objections', 'project_id IN (SELECT id FROM project.projects)');--> statement-breakpoint
SELECT security.apply_rls('project.deliverables', 'project_id IN (SELECT id FROM project.projects)');--> statement-breakpoint
SELECT security.apply_rls('interaction.events', 'session_id IN (SELECT id FROM interaction.sessions)');--> statement-breakpoint
SELECT security.apply_rls('interaction.activities', 'session_id IN (SELECT id FROM interaction.sessions)');--> statement-breakpoint
SELECT security.apply_rls('interaction.decisions', 'session_id IN (SELECT id FROM interaction.sessions)');--> statement-breakpoint
SELECT security.apply_rls('interaction.tool_executions', 'session_id IN (SELECT id FROM interaction.sessions)');--> statement-breakpoint
SELECT security.apply_rls('interaction.reflections', 'session_id IN (SELECT id FROM interaction.sessions)');--> statement-breakpoint
SELECT security.apply_rls('interaction.moments', 'thread_id IN (SELECT id FROM interaction.threads)');--> statement-breakpoint
SELECT security.apply_rls('interaction.annotations', 'moment_id IN (SELECT id FROM interaction.moments)');--> statement-breakpoint

-- Application role: NOLOGIN, no BYPASSRLS, owns no tables. Login roles are granted membership by operators.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aporia_app') THEN
    CREATE ROLE aporia_app NOLOGIN NOBYPASSRLS;
  END IF;
END
$$;--> statement-breakpoint
GRANT USAGE ON SCHEMA knowledge, learner, project, interaction, security TO aporia_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA knowledge, learner, project, interaction, security TO aporia_app;--> statement-breakpoint

-- Stub: will regenerate learner projections and moment/reflection rows for one session.
CREATE OR REPLACE FUNCTION interaction.rebuild_projections(p_session_id uuid) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE 'interaction.rebuild_projections(%) is a stub; no projection was rebuilt', p_session_id;
END;
$$;
