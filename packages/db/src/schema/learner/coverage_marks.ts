import { sql } from "drizzle-orm";
import { check, index, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { timestampTz } from "../_shared/columns";
import { learner } from "../_shared/pg-schemas";
import { events } from "../interaction/events";
import { threads } from "../interaction/threads";
import { learners } from "./learners";

// Coverage ledger per thread and concept (ADR-036 decision 6, SPEC-06). One row per (event, thread, concept, mark),
// written by the event projector. The primary key makes replays and duplicate deliveries no-ops.
export const coverageMarks = learner.table(
  "coverage_marks",
  {
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    conceptKey: text("concept_key").notNull(),
    mark: text("mark").notNull(),
    recordedAt: timestampTz("recorded_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "learner_coverage_marks_pk",
      columns: [table.eventId, table.threadId, table.conceptKey, table.mark],
    }),
    check(
      "learner_coverage_marks_mark_check",
      sql`mark in ('seen', 'practiced', 'explained', 'review', 'independent')`,
    ),
    check(
      "learner_coverage_marks_key_check",
      sql`concept_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(concept_key) <= 64`,
    ),
    index("learner_coverage_marks_learner_thread_idx").on(
      table.learnerId,
      table.threadId,
      table.conceptKey,
    ),
  ],
);
