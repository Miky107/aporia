import { sql } from "drizzle-orm";
import { index, integer, jsonb, real, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { learner } from "../_shared/pg-schemas";
import { activities } from "../interaction/activities";
import { events } from "../interaction/events";
import { moments } from "../interaction/moments";
import { sessions } from "../interaction/sessions";
import { threads } from "../interaction/threads";
import { learners } from "./learners";

// ADR-008 evidence ledger. kn_ids replaces the free-text competency_id: every id is a
// knowledge.knowledge_nodes.id (checked by the projector; PostgreSQL cannot FK an array).
// event_id is NULL only for rows that predate evidence.recorded; the partial unique index
// makes projector replays idempotent.
export const assessmentEvidence = learner.table(
  "assessment_evidence",
  {
    id: uuidPrimaryKey(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
    knIds: uuid("kn_ids").array().notNull().default(sql`'{}'::uuid[]`),
    eventId: text("event_id").references(() => events.id),
    momentId: uuid("moment_id").references(() => moments.id),
    threadId: uuid("thread_id").references(() => threads.id),
    itemHash: text("item_hash"),
    activityId: uuid("activity_id").references(() => activities.id),
    sessionId: uuid("session_id").references(() => sessions.id),
    kind: text("kind").notNull(),
    outcome: text("outcome"),
    weight: real("weight"),
    confidence: real("confidence"),
    helpLevel: integer("help_level"),
    verifier: jsonb("verifier"),
    interpretation: jsonb("interpretation"),
    response: jsonb("response"),
    createdAt: createdAtColumn(),
  },
  (table) => [
    uniqueIndex("assessment_evidence_event_id_idx")
      .on(table.eventId)
      .where(sql`event_id IS NOT NULL`),
    index("assessment_evidence_learner_thread_created_idx").on(
      table.learnerId,
      table.threadId,
      table.createdAt.desc(),
    ),
    index("assessment_evidence_kn_ids_gin_idx").using("gin", table.knIds),
  ],
);
