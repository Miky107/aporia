import { sql } from "drizzle-orm";
import { index, jsonb, real, text, uniqueIndex, unique, uuid } from "drizzle-orm/pg-core";
import { invocations } from "../ai/invocations";
import { bitemporalColumns, timestampTz } from "../_shared/columns";
import { graph } from "../_shared/pg-schemas";
import { embedding1024 } from "../_types/vector";
import { events } from "../interaction/events";
import { threads } from "../interaction/threads";
import { learners } from "../learner/learners";

// Per-learner history layer (R-10 section 2.1). Written only by the event projector.
// id is deterministic: uuidv5(source_event_id, ordinal), so replays reproduce identical rows.
// body may carry a sealed envelope (see crypto/envelope.ts); embedding stays plain under RLS (R-10 R1).
export const learnerNodes = graph.table(
  "nodes",
  {
    id: uuid("id").primaryKey(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id").references(() => threads.id),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: jsonb("body").$type<Record<string, unknown>>().notNull().default({}),
    state: text("state"),
    importance: real("importance"),
    embedding: embedding1024("embedding"),
    // ADR-036 decision 1: a concept is identified per learner by its canonical key (kind = 'concept').
    canonicalKey: text("canonical_key"),
    embeddingModel: text("embedding_model"),
    embeddingAt: timestampTz("embedding_at"),
    origin: text("origin").notNull(),
    confidence: real("confidence"),
    sourceEventId: text("source_event_id")
      .notNull()
      .references(() => events.id),
    aiInvocationId: uuid("ai_invocation_id").references(() => invocations.id),
    ...bitemporalColumns(),
    recordedAt: timestampTz("recorded_at").notNull().defaultNow(),
  },
  (table) => [
    // Composite target so edges can pin both endpoints to the same learner.
    unique("graph_nodes_learner_id_id_unique").on(table.learnerId, table.id),
    index("graph_nodes_learner_kind_recorded_idx")
      .on(table.learnerId, table.kind, table.recordedAt.desc())
      .where(sql`t_invalid IS NULL`),
    index("graph_nodes_learner_thread_recorded_idx").on(
      table.learnerId,
      table.threadId,
      table.recordedAt.desc(),
    ),
    uniqueIndex("graph_nodes_learner_concept_key_unique")
      .on(table.learnerId, table.canonicalKey)
      .where(sql`kind = 'concept'`),
    index("graph_nodes_source_event_id_idx").on(table.sourceEventId),
    index("graph_nodes_ai_invocation_id_idx").on(table.aiInvocationId),
  ],
);
