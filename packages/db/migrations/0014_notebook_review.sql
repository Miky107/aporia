CREATE TABLE "interaction"."thread_summaries" (
	"thread_id" uuid PRIMARY KEY NOT NULL,
	"learner_id" uuid NOT NULL,
	"text" text NOT NULL,
	"lang" text NOT NULL,
	"source_event_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"last_event_id" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "thread_summaries_sources_check" CHECK (jsonb_typeof("interaction"."thread_summaries"."source_event_ids") = 'array' AND jsonb_array_length("interaction"."thread_summaries"."source_event_ids") <= 200)
);
--> statement-breakpoint
CREATE TABLE "interaction"."notebook_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"learner_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL,
	"session_id" uuid,
	"kind" text NOT NULL,
	"source_event_id" text NOT NULL,
	"moment_id" uuid,
	"body_sealed" text NOT NULL,
	"resolved_by_event_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notebook_entries_kind_check" CHECK (kind in ('pin', 'prediction', 'justification', 'question', 'explanation'))
);
--> statement-breakpoint
CREATE TABLE "interaction"."notebook_cursors" (
	"learner_id" uuid PRIMARY KEY NOT NULL,
	"last_event_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interaction"."review_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL,
	"moment_id" uuid NOT NULL,
	"concept_id" text NOT NULL,
	"concept_label" text NOT NULL,
	"prompt_sealed" text,
	"lang" text,
	"due_at" timestamp with time zone NOT NULL,
	"fsrs_state" jsonb NOT NULL,
	"last_reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_items_learner_moment_concept_unique" UNIQUE("learner_id","moment_id","concept_id"),
	CONSTRAINT "review_items_label_check" CHECK (length("interaction"."review_items"."concept_label") between 1 and 80),
	CONSTRAINT "review_items_fsrs_check" CHECK (jsonb_typeof("interaction"."review_items"."fsrs_state") = 'object'),
	CONSTRAINT "review_items_prompt_check" CHECK (("interaction"."review_items"."prompt_sealed" IS NULL) = ("interaction"."review_items"."lang" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "interaction"."review_answers" (
	"id" text PRIMARY KEY NOT NULL,
	"learner_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"answer_sealed" text NOT NULL,
	"outcome" text NOT NULL,
	"certainty" text NOT NULL,
	"grade" smallint,
	"answered_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_answers_outcome_check" CHECK (outcome in ('none', 'partial', 'full', 'unclear')),
	CONSTRAINT "review_answers_certainty_check" CHECK (certainty in ('low', 'medium', 'high')),
	CONSTRAINT "review_answers_grade_check" CHECK ("interaction"."review_answers"."grade" IS NULL OR "interaction"."review_answers"."grade" BETWEEN 1 AND 4)
);
--> statement-breakpoint
ALTER TABLE "interaction"."threads" ADD COLUMN "lang" text;--> statement-breakpoint
ALTER TABLE "interaction"."thread_summaries" ADD CONSTRAINT "thread_summaries_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."thread_summaries" ADD CONSTRAINT "thread_summaries_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."notebook_entries" ADD CONSTRAINT "notebook_entries_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."notebook_entries" ADD CONSTRAINT "notebook_entries_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."notebook_entries" ADD CONSTRAINT "notebook_entries_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "interaction"."sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."notebook_cursors" ADD CONSTRAINT "notebook_cursors_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."review_items" ADD CONSTRAINT "review_items_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."review_items" ADD CONSTRAINT "review_items_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."review_answers" ADD CONSTRAINT "review_answers_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."review_answers" ADD CONSTRAINT "review_answers_item_id_review_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "interaction"."review_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "thread_summaries_learner_idx" ON "interaction"."thread_summaries" USING btree ("learner_id");--> statement-breakpoint
CREATE INDEX "thread_summaries_text_fts_idx" ON "interaction"."thread_summaries" USING gin (to_tsvector('simple', "text"));--> statement-breakpoint
CREATE UNIQUE INDEX "notebook_entries_kind_source_unique" ON "interaction"."notebook_entries" USING btree ("kind","source_event_id");--> statement-breakpoint
CREATE INDEX "notebook_entries_thread_kind_idx" ON "interaction"."notebook_entries" USING btree ("learner_id","thread_id","kind","created_at","id");--> statement-breakpoint
CREATE INDEX "notebook_entries_moment_idx" ON "interaction"."notebook_entries" USING btree ("learner_id","moment_id");--> statement-breakpoint
CREATE INDEX "review_items_learner_due_idx" ON "interaction"."review_items" USING btree ("learner_id","due_at");--> statement-breakpoint
CREATE INDEX "review_answers_item_answered_idx" ON "interaction"."review_answers" USING btree ("item_id","answered_at","id");--> statement-breakpoint
CREATE INDEX "threads_title_fts_idx" ON "interaction"."threads" USING gin (to_tsvector('simple', coalesce("title", '')));--> statement-breakpoint
-- Row-level security on every new table, keyed by the learner scope set by withLearnerScope (0002_hardening).
SELECT security.apply_rls('interaction.thread_summaries', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('interaction.notebook_entries', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('interaction.notebook_cursors', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('interaction.review_items', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('interaction.review_answers', 'learner_id = security.current_learner_id()');--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON interaction.thread_summaries, interaction.notebook_entries, interaction.notebook_cursors, interaction.review_items TO aporia_app;--> statement-breakpoint
-- review_answers is append-only for the app role: no UPDATE or DELETE grant (the trigger below rejects both anyway).
GRANT SELECT, INSERT ON interaction.review_answers TO aporia_app;--> statement-breakpoint
-- Append-only history of answers (ADR-025), mirroring events and moments.
CREATE TRIGGER review_answers_append_only BEFORE UPDATE OR DELETE ON interaction.review_answers
  FOR EACH ROW EXECUTE FUNCTION security.reject_mutation();--> statement-breakpoint
-- aporia:destructive-ok: the TRUNCATE here only installs a trigger that rejects TRUNCATE; no data is removed
CREATE TRIGGER review_answers_no_truncate BEFORE TRUNCATE ON interaction.review_answers
  FOR EACH STATEMENT EXECUTE FUNCTION security.reject_mutation();--> statement-breakpoint
-- Erasure of review answers. The generic append-only erase (0011) does not cover this table, and the cascade from
-- review_items would be rejected for aporia_app, so the eraser role deletes the learner's answers here first and
-- the TARGETS loop removes review_items afterwards.
GRANT SELECT, DELETE ON interaction.review_answers TO aporia_eraser;--> statement-breakpoint
CREATE POLICY erase_scope_review_answers ON interaction.review_answers FOR DELETE TO aporia_eraser
  USING (learner_id = security.erase_target_learner());--> statement-breakpoint
CREATE OR REPLACE FUNCTION security.erase_learner_review_answers(p_learner_id uuid) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  removed bigint;
BEGIN
  -- Same scope guard as erase_learner_append_only: only the learner the caller is scoped to may be erased.
  IF p_learner_id IS NULL OR p_learner_id IS DISTINCT FROM security.current_learner_id() THEN
    RAISE EXCEPTION 'erase_learner_review_answers: caller learner scope does not match' USING ERRCODE = '42501';
  END IF;
  PERFORM set_config('app.erase_learner_id', p_learner_id::text, true);
  DELETE FROM interaction.review_answers WHERE learner_id = p_learner_id;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$$;--> statement-breakpoint
ALTER FUNCTION security.erase_learner_review_answers(uuid) OWNER TO aporia_eraser;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION security.erase_learner_review_answers(uuid) TO aporia_app;
