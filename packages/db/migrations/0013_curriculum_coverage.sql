CREATE TABLE "learner"."thread_curriculum_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"input_hash" text NOT NULL,
	"job_id" uuid,
	"draft" jsonb NOT NULL,
	"compiled" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learner_thread_curriculum_versions_version_unique" UNIQUE("thread_id","version"),
	CONSTRAINT "learner_thread_curriculum_versions_input_unique" UNIQUE("thread_id","input_hash"),
	CONSTRAINT "learner_thread_curriculum_versions_version_check" CHECK (version >= 1)
);
--> statement-breakpoint
CREATE TABLE "learner"."coverage_marks" (
	"event_id" text NOT NULL,
	"learner_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL,
	"concept_key" text NOT NULL,
	"mark" text NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learner_coverage_marks_pk" PRIMARY KEY("event_id","thread_id","concept_key","mark"),
	CONSTRAINT "learner_coverage_marks_mark_check" CHECK (mark in ('seen', 'practiced', 'explained', 'review')),
	CONSTRAINT "learner_coverage_marks_key_check" CHECK (concept_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(concept_key) <= 64)
);
--> statement-breakpoint
ALTER TABLE "learner"."thread_curriculum_versions" ADD CONSTRAINT "thread_curriculum_versions_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."thread_curriculum_versions" ADD CONSTRAINT "thread_curriculum_versions_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."coverage_marks" ADD CONSTRAINT "coverage_marks_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "interaction"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."coverage_marks" ADD CONSTRAINT "coverage_marks_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner"."coverage_marks" ADD CONSTRAINT "coverage_marks_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "learner_thread_curriculum_versions_learner_thread_idx" ON "learner"."thread_curriculum_versions" USING btree ("learner_id","thread_id");--> statement-breakpoint
CREATE INDEX "learner_coverage_marks_learner_thread_idx" ON "learner"."coverage_marks" USING btree ("learner_id","thread_id","concept_key");--> statement-breakpoint
CREATE OR REPLACE FUNCTION security.reject_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'table %.% is immutable', TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;--> statement-breakpoint
CREATE TRIGGER thread_curriculum_versions_immutable BEFORE UPDATE ON learner.thread_curriculum_versions
  FOR EACH ROW EXECUTE FUNCTION security.reject_update();--> statement-breakpoint
SELECT security.apply_rls('learner.thread_curriculum_versions', 'learner_id = security.current_learner_id()');--> statement-breakpoint
SELECT security.apply_rls('learner.coverage_marks', 'learner_id = security.current_learner_id()');--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON learner.thread_curriculum_versions, learner.coverage_marks TO aporia_app;
