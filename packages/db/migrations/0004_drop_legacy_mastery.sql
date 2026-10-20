-- 0004: backfill + tighten, merge the three mastery models into graph.mastery (R-10 2.1), pin column
-- removal, RLS/grants for the new layers, drop of the plpgsql rebuild_projections stub.
--
-- FORWARD SAFETY: every step is idempotent over existing rows. Legacy rows that cannot be mapped to a
-- knowledge node are preserved in learner.mastery_migration_orphans instead of being dropped silently.
--
-- DOWN-MIGRATION NOTES (manual, not auto-applied):
--   1. Recreate learner.kcs and learner.learner_competencies (see 0001), DROP VIEW learner.learner_competencies first.
--   2. Copy graph.mastery back: competency_id = kn_id::text, estimate/uncertainty from the generated columns;
--      restore rows from learner.mastery_migration_orphans (payload holds the original row).
--   3. Re-add learner.assessment_evidence.competency_id (= kn_ids[1]::text) and interaction.moments.pinned_name
--      (= name of the open interaction.moment_pins row for that moment, if any); moments are append-only, so
--      disable moments_append_only around that UPDATE.
--   4. ALTER interaction.events ALTER learner_id DROP NOT NULL; restore the session-subquery RLS policy.
--   5. Recreate interaction.rebuild_projections (stub in 0002). Events keep learner_id/thread_id (harmless).

-- Backfill events.learner_id / thread_id from the owning session. The append-only trigger is lifted for this
-- single statement only, inside the migration transaction, and always restored.
ALTER TABLE interaction.events DISABLE TRIGGER events_append_only;--> statement-breakpoint
UPDATE interaction.events e SET learner_id = s.learner_id, thread_id = s.thread_id
  FROM interaction.sessions s WHERE s.id = e.session_id AND (e.learner_id IS NULL OR e.thread_id IS NULL);--> statement-breakpoint
ALTER TABLE interaction.events ENABLE TRIGGER events_append_only;--> statement-breakpoint
ALTER TABLE interaction.events ALTER COLUMN learner_id SET NOT NULL;--> statement-breakpoint

-- Mastery merge 1/3: learner_competencies rows whose competency_id is a known knowledge node id.
-- Beta pseudo-counts n = m(1-m)/s^2 - 1 reconstruct the posterior from (estimate, uncertainty); defaults otherwise.
INSERT INTO graph.mastery (learner_id, kn_id, alpha, beta, state, help_profile, next_review_at, updated_at)
SELECT lc.learner_id, kn.id,
  CASE WHEN n.n > 0 THEN lc.estimate * n.n ELSE 1 END,
  CASE WHEN n.n > 0 THEN (1 - lc.estimate) * n.n ELSE 1 END,
  CASE WHEN lc.state IN ('not_introduced','introduced','practiced','demonstrated','consolidated','needs_review')
       THEN lc.state ELSE 'introduced' END,
  lc.help_profile, lc.next_review_at, lc.updated_at
FROM learner.learner_competencies lc
JOIN knowledge.knowledge_nodes kn ON lc.competency_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND kn.id = lc.competency_id::uuid
CROSS JOIN LATERAL (SELECT CASE WHEN lc.estimate > 0 AND lc.estimate < 1 AND lc.uncertainty > 0
  THEN lc.estimate * (1 - lc.estimate) / (lc.uncertainty * lc.uncertainty) - 1 END AS n) n
ON CONFLICT (learner_id, kn_id) DO NOTHING;--> statement-breakpoint

-- Mastery merge 2/3: kcs rows by exact, unambiguous title match (two pseudo-observations around p_mastery).
INSERT INTO graph.mastery (learner_id, kn_id, alpha, beta, state, updated_at)
SELECT k.learner_id, m.id,
  1 + COALESCE(k.p_mastery, 0.5), 1 + (1 - COALESCE(k.p_mastery, 0.5)), 'introduced', k.updated_at
FROM learner.kcs k
JOIN LATERAL (SELECT min(id::text)::uuid AS id FROM knowledge.knowledge_nodes WHERE title = k.name
  HAVING count(*) = 1) m ON true
ON CONFLICT (learner_id, kn_id) DO NOTHING;--> statement-breakpoint

-- Orphans: anything not carried over, plus the free-form self_report which graph.mastery does not model.
INSERT INTO learner.mastery_migration_orphans (learner_id, source, source_key, payload)
SELECT lc.learner_id, 'learner_competencies', lc.competency_id, to_jsonb(lc)
FROM learner.learner_competencies lc
WHERE NOT EXISTS (
  SELECT 1 FROM graph.mastery gm
  WHERE gm.learner_id = lc.learner_id AND gm.kn_id::text = lc.competency_id);--> statement-breakpoint
INSERT INTO learner.mastery_migration_orphans (learner_id, source, source_key, payload)
SELECT lc.learner_id, 'learner_competencies.self_report', lc.competency_id, lc.self_report
FROM learner.learner_competencies lc WHERE lc.self_report IS NOT NULL;--> statement-breakpoint
INSERT INTO learner.mastery_migration_orphans (learner_id, source, source_key, payload)
SELECT k.learner_id, 'kcs', k.id::text, to_jsonb(k)
FROM learner.kcs k
WHERE (SELECT count(*) FROM knowledge.knowledge_nodes WHERE title = k.name) <> 1;--> statement-breakpoint

-- Mastery merge 3/3: assessment_evidence.competency_id -> kn_ids when it names a known node.
UPDATE learner.assessment_evidence ev SET kn_ids = ARRAY[ev.competency_id::uuid]
WHERE ev.competency_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND EXISTS (SELECT 1 FROM knowledge.knowledge_nodes kn WHERE kn.id = ev.competency_id::uuid);--> statement-breakpoint
INSERT INTO learner.mastery_migration_orphans (learner_id, source, source_key, payload)
SELECT ev.learner_id, 'assessment_evidence', ev.id::text, jsonb_build_object('competency_id', ev.competency_id)
FROM learner.assessment_evidence ev WHERE cardinality(ev.kn_ids) = 0;--> statement-breakpoint

-- Generated by drizzle-kit: drop legacy tables/columns (data was carried over above).
DROP TABLE "learner"."learner_competencies" CASCADE;--> statement-breakpoint
DROP TABLE "learner"."kcs" CASCADE;--> statement-breakpoint
ALTER TABLE "learner"."assessment_evidence" DROP COLUMN "competency_id";--> statement-breakpoint
ALTER TABLE "interaction"."moments" DROP COLUMN "pinned_name";

-- Compatibility view (R-10 R4), kept one release. security_invoker keeps graph.mastery RLS in force.
CREATE VIEW learner.learner_competencies WITH (security_invoker = true) AS
SELECT learner_id, kn_id::text AS competency_id, state, estimate, uncertainty, next_review_at, help_profile,
  NULL::jsonb AS self_report, updated_at
FROM graph.mastery;--> statement-breakpoint

-- Events: direct per-learner RLS (no subquery on reads); inserts must also target the learner's own session.
SELECT security.apply_rls('interaction.events', 'learner_id = security.current_learner_id()',
  'learner_id = security.current_learner_id() AND session_id IN (SELECT id FROM interaction.sessions)');--> statement-breakpoint
SELECT security.apply_rls('graph.nodes', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('graph.edges', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('graph.mastery', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('graph.frontier', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('graph.projection_cursor', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('ai.invocations', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('interaction.moment_pins', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('learner.mastery_migration_orphans', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('knowledge.section_objective_links',
  'objective_id IN (SELECT id FROM knowledge.learning_objectives)');--> statement-breakpoint

-- Grants for the new schemas/objects; the shared versioned curriculum layer is read-only for the app role
-- (it is published by a privileged curriculum publisher, never by request handlers).
GRANT USAGE ON SCHEMA ai, graph TO aporia_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ai, graph, knowledge, learner, project, interaction, security TO aporia_app;--> statement-breakpoint
REVOKE INSERT, UPDATE, DELETE ON knowledge.prereq_closure, knowledge.curriculum_versions, knowledge.contract_scope FROM aporia_app;--> statement-breakpoint

-- Replaced by the versioned TypeScript projector (packages/db/src/projections).
DROP FUNCTION IF EXISTS interaction.rebuild_projections(uuid);
