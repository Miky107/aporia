-- One review item per (learner, moment). The api creates at most one item per pinned moment; this index is the race
-- guard that createItem's ON CONFLICT targets. A database that already holds two items for one moment (from the
-- earlier per-concept dedupe) cannot apply this index until one of them is removed by hand: answers are append-only.
CREATE UNIQUE INDEX "review_items_learner_moment_unique" ON "interaction"."review_items" USING btree ("learner_id","moment_id");--> statement-breakpoint
-- concept_id holds a canonical concept key or nothing. It is not a label, so it may be null until a key resolves.
ALTER TABLE "interaction"."review_items" ALTER COLUMN "concept_id" DROP NOT NULL;--> statement-breakpoint
-- Newest-first keyset pages of the learner's review items (listPage).
CREATE INDEX "review_items_learner_created_idx" ON "interaction"."review_items" USING btree ("learner_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
-- Oldest-first keyset pages of the learner's notebook entries (the export section).
CREATE INDEX "notebook_entries_learner_created_idx" ON "interaction"."notebook_entries" USING btree ("learner_id","created_at","id");
