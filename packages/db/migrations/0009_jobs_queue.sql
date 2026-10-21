ALTER TABLE "interaction"."jobs" ADD COLUMN "payload" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "interaction"."jobs" ADD COLUMN "attempt" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "interaction"."jobs" ADD COLUMN "max_attempts" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "interaction"."jobs" ADD COLUMN "run_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "interaction"."jobs" ADD COLUMN "dedupe_key" text;--> statement-breakpoint
ALTER TABLE "interaction"."jobs" ADD COLUMN "locked_by" text;--> statement-breakpoint
ALTER TABLE "interaction"."jobs" ADD COLUMN "locked_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "interaction"."jobs" ADD COLUMN "cancel_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "interaction"."jobs" ADD COLUMN "last_error" text;--> statement-breakpoint
ALTER TABLE "interaction"."jobs" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "interaction"."jobs" ADD COLUMN "finished_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "jobs_open_dedupe_idx" ON "interaction"."jobs" USING btree ("owner_id","kind","dedupe_key") WHERE "interaction"."jobs"."dedupe_key" IS NOT NULL AND "interaction"."jobs"."status" IN ('queued', 'running');--> statement-breakpoint
CREATE INDEX "jobs_queued_claim_idx" ON "interaction"."jobs" USING btree ("kind","run_at") WHERE "interaction"."jobs"."status" = 'queued';--> statement-breakpoint
CREATE INDEX "jobs_running_lease_idx" ON "interaction"."jobs" USING btree ("locked_until") WHERE "interaction"."jobs"."status" = 'running';--> statement-breakpoint
ALTER TABLE "interaction"."jobs" ADD CONSTRAINT "jobs_status_check" CHECK ("interaction"."jobs"."status" IN ('queued', 'running', 'succeeded', 'failed', 'cancelled'));--> statement-breakpoint
ALTER TABLE "interaction"."jobs" ADD CONSTRAINT "jobs_attempt_check" CHECK ("interaction"."jobs"."attempt" >= 0 AND "interaction"."jobs"."max_attempts" >= 1);