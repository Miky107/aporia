import { sql } from "drizzle-orm";
import { check, index, jsonb, smallint, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { learners } from "../learner/learners";
import { threads } from "./threads";

export const CHALLENGE_CONCEPT_LABEL_MAX = 80;
export const CHALLENGE_LEVEL_MAX = 5;

// Aporia-proposed challenges: one track per (learner, concept). The track carries the scheduling state (stage, level,
// support, FSRS card, due date) and, once prepared, the sealed current problem with its grounded answer and the last few
// problems it must not repeat (previous_sealed, kept while the next problem is written). spec_sealed and lang are null
// until the track is prepared and set together. history is a short list of attempt outcomes (no answer text) and is
// server-only, like fsrs_state.
export const challenges = interaction.table(
  "challenges",
  {
    id: uuidPrimaryKey(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    conceptKey: text("concept_key").notNull(),
    conceptLabel: text("concept_label").notNull(),
    momentId: uuid("moment_id"),
    stage: text("stage").notNull(),
    level: smallint("level").notNull(),
    support: text("support").notNull(),
    fsrsState: jsonb("fsrs_state").$type<Record<string, unknown>>().notNull(),
    dueAt: timestampTz("due_at").notNull(),
    specSealed: text("spec_sealed"),
    previousSealed: text("previous_sealed"),
    lang: text("lang"),
    history: jsonb("history").$type<readonly Record<string, unknown>[]>().notNull().default([]),
    createdAt: createdAtColumn(),
    updatedAt: timestampTz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("challenges_learner_concept_unique").on(t.learnerId, t.conceptKey),
    index("challenges_learner_due_idx").on(t.learnerId, t.dueAt),
    check(
      "challenges_label_check",
      sql`length(${t.conceptLabel}) between 1 and ${sql.raw(String(CHALLENGE_CONCEPT_LABEL_MAX))}`,
    ),
    check("challenges_key_check", sql`length(${t.conceptKey}) between 1 and 200`),
    check("challenges_stage_check", sql`${t.stage} in ('solve', 'transfer')`),
    check("challenges_support_check", sql`${t.support} in ('independent', 'stepped')`),
    check(
      "challenges_level_check",
      sql`${t.level} between 1 and ${sql.raw(String(CHALLENGE_LEVEL_MAX))}`,
    ),
    check("challenges_fsrs_check", sql`jsonb_typeof(${t.fsrsState}) = 'object'`),
    check("challenges_history_check", sql`jsonb_typeof(${t.history}) = 'array'`),
    check("challenges_spec_check", sql`(${t.specSealed} IS NULL) = (${t.lang} IS NULL)`),
  ],
);
