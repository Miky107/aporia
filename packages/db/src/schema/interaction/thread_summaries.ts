import { sql } from "drizzle-orm";
import { check, index, jsonb, text, uuid } from "drizzle-orm/pg-core";
import { timestampTz } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { learners } from "../learner/learners";
import { threads } from "./threads";

export const MAX_SUMMARY_SOURCE_EVENTS = 200;

// PLAINTEXT on purpose: thread search runs Postgres full-text search over `text` (index threads/summary FTS in
// 0014_notebook_review). Trade-off: the summary is readable by anyone with database access, so it is derived
// from learner turns only and erased with the thread. Do not copy raw turn content into it.
export const threadSummaries = interaction.table(
  "thread_summaries",
  {
    threadId: uuid("thread_id")
      .primaryKey()
      .references(() => threads.id, { onDelete: "cascade" }),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
    text: text("text").notNull(),
    lang: text("lang").notNull(),
    sourceEventIds: jsonb("source_event_ids")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    lastEventId: text("last_event_id").notNull(),
    updatedAt: timestampTz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check(
      "thread_summaries_sources_check",
      sql`jsonb_typeof(${t.sourceEventIds}) = 'array' AND jsonb_array_length(${t.sourceEventIds}) <= ${sql.raw(String(MAX_SUMMARY_SOURCE_EVENTS))}`,
    ),
    index("thread_summaries_learner_idx").on(t.learnerId),
    index("thread_summaries_text_fts_idx").using("gin", sql`to_tsvector('simple', ${t.text})`),
  ],
);
