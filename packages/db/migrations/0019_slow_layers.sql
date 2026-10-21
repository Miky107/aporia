-- Slow layers: checked drawing code written after a catalog gap, served to the slow-layer frame by sandbox_ref.
CREATE TABLE "interaction"."slow_layers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"moment_id" text NOT NULL,
	"turn_id" text NOT NULL,
	"sandbox_ref" uuid NOT NULL,
	"kind" text NOT NULL,
	"code" text NOT NULL,
	"concept" text NOT NULL,
	"gap_reported_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "slow_layers_kind_check" CHECK ("interaction"."slow_layers"."kind" in ('canvas', 'svg')),
	CONSTRAINT "slow_layers_code_check" CHECK (length("interaction"."slow_layers"."code") between 1 and 8000),
	CONSTRAINT "slow_layers_concept_check" CHECK (length("interaction"."slow_layers"."concept") <= 200)
);
--> statement-breakpoint
ALTER TABLE "interaction"."slow_layers" ADD CONSTRAINT "slow_layers_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interaction"."slow_layers" ADD CONSTRAINT "slow_layers_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "interaction"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "slow_layers_sandbox_ref_unique" ON "interaction"."slow_layers" USING btree ("sandbox_ref");--> statement-breakpoint
CREATE INDEX "slow_layers_learner_thread_idx" ON "interaction"."slow_layers" USING btree ("learner_id","thread_id");--> statement-breakpoint
SELECT security.apply_rls('interaction.slow_layers', 'learner_id = security.current_learner_id()');--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON interaction.slow_layers TO aporia_app;
