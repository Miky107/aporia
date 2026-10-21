-- Aporia-proposed challenges: one track per (learner, concept), plus the 'independent' coverage mark (solved without
-- help in a challenge).
CREATE TABLE "interaction"."challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL,
	"concept_key" text NOT NULL,
	"concept_label" text NOT NULL,
	"moment_id" uuid,
	"stage" text NOT NULL,
	"level" smallint NOT NULL,
	"support" text NOT NULL,
	"fsrs_state" jsonb NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"spec_sealed" text,
	"previous_sealed" text,
	"lang" text,
	"history" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "challenges_label_check" CHECK (length("interaction"."challenges"."concept_label") between 1 and 80),
	CONSTRAINT "challenges_key_check" CHECK (length("interaction"."challenges"."concept_key") between 1 and 200),
	CONSTRAINT "challenges_stage_check" CHECK ("interaction"."challenges"."stage" in ('solve', 'transfer')),
	CONSTRAINT "challenges_support_check" CHECK ("interaction"."challenges"."support" in ('independent', 'stepped')),
	CONSTRAINT "challenges_level_check" CHECK ("interaction"."challenges"."level" between 1 and 5),
	CONSTRAINT "challenges_fsrs_check" CHECK (jsonb_typeof("interaction"."challenges"."fsrs_state") = 'object'),
	CONSTRAINT "challenges_history_check" CHECK (jsonb_typeof("interaction"."challenges"."history") = 'array'),
	CONSTRAINT "challenges_spec_check" CHECK (("interaction"."challenges"."spec_sealed" IS NULL) = ("interaction"."challenges"."lang" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "learner"."coverage_marks" DROP CONSTRAINT "learner_coverage_marks_mark_check";--> statement-breakpoint
ALTER TABLE "interaction"."challenges" ADD CONSTRAINT "challenges_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."challenges" ADD CONSTRAINT "challenges_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "challenges_learner_concept_unique" ON "interaction"."challenges" USING btree ("learner_id","concept_key");--> statement-breakpoint
CREATE INDEX "challenges_learner_due_idx" ON "interaction"."challenges" USING btree ("learner_id","due_at");--> statement-breakpoint
ALTER TABLE "learner"."coverage_marks" ADD CONSTRAINT "learner_coverage_marks_mark_check" CHECK (mark in ('seen', 'practiced', 'explained', 'review', 'independent'));--> statement-breakpoint
SELECT security.apply_rls('interaction.challenges', 'learner_id = security.current_learner_id()');--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON interaction.challenges TO aporia_app;
