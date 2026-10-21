import { sql } from "drizzle-orm";
import { check, index, jsonb, text, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { learners } from "../learner/learners";
import { threads } from "./threads";

export const REVIEW_CONCEPT_LABEL_MAX = 80;

// Spaced-review items derived from a compiled moment. There is one item per (learner, moment): the unique index is
// the race guard for createItem. fsrs_state is server-only scheduling state (stability, difficulty, state, reps,
// lapses, lastReviewAt) and is never returned to clients. prompt_sealed and lang are null until the item is prepared,
// and then both are set together (CHECK below).
export const reviewItems = interaction.table(
  "review_items",
  {
    id: uuidPrimaryKey(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    momentId: uuid("moment_id").notNull(),
    // Canonical concept key (graph.nodes.canonical_key) of the concept the moment teaches. Null while no key can be
    // resolved for the moment, which is the case today: the review path has no moment-to-concept link yet. It is not a
    // label; conceptLabel carries the human-readable name.
    conceptId: text("concept_id"),
    conceptLabel: text("concept_label").notNull(),
    promptSealed: text("prompt_sealed"),
    lang: text("lang"),
    dueAt: timestampTz("due_at").notNull(),
    fsrsState: jsonb("fsrs_state").$type<Record<string, unknown>>().notNull(),
    lastReviewedAt: timestampTz("last_reviewed_at"),
    createdAt: createdAtColumn(),
    updatedAt: timestampTz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    unique("review_items_learner_moment_concept_unique").on(t.learnerId, t.momentId, t.conceptId),
    uniqueIndex("review_items_learner_moment_unique").on(t.learnerId, t.momentId),
    index("review_items_learner_due_idx").on(t.learnerId, t.dueAt),
    index("review_items_learner_created_idx").on(t.learnerId, t.createdAt.desc(), t.id.desc()),
    check(
      "review_items_label_check",
      sql`length(${t.conceptLabel}) between 1 and ${sql.raw(String(REVIEW_CONCEPT_LABEL_MAX))}`,
    ),
    check("review_items_fsrs_check", sql`jsonb_typeof(${t.fsrsState}) = 'object'`),
    check("review_items_prompt_check", sql`(${t.promptSealed} IS NULL) = (${t.lang} IS NULL)`),
  ],
);
