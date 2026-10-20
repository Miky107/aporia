import { sql } from "drizzle-orm";
import { check, foreignKey, index, real, text, uuid } from "drizzle-orm/pg-core";
import { invocations } from "../ai/invocations";
import { bitemporalColumns, timestampTz } from "../_shared/columns";
import { graph } from "../_shared/pg-schemas";
import { events } from "../interaction/events";
import { knowledgeNodes } from "../knowledge/knowledge_nodes";
import { learners } from "../learner/learners";
import { learnerNodes } from "./nodes";

// Exactly one target: a learner node (to_id) or a shared knowledge node (to_kn_id), each with its own FK.
// Composite FKs keep both endpoints inside the edge's own learner.
export const learnerEdges = graph.table(
  "edges",
  {
    id: uuid("id").primaryKey(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    fromId: uuid("from_id").notNull(),
    toId: uuid("to_id"),
    toKnId: uuid("to_kn_id").references(() => knowledgeNodes.id),
    weight: real("weight"),
    polarity: text("polarity"),
    confidence: real("confidence"),
    origin: text("origin").notNull(),
    sourceEventId: text("source_event_id")
      .notNull()
      .references(() => events.id),
    aiInvocationId: uuid("ai_invocation_id").references(() => invocations.id),
    ...bitemporalColumns(),
    recordedAt: timestampTz("recorded_at").notNull().defaultNow(),
  },
  (table) => [
    check("graph_edges_exactly_one_target", sql`num_nonnulls(${table.toId}, ${table.toKnId}) = 1`),
    foreignKey({
      name: "graph_edges_from_fk",
      columns: [table.learnerId, table.fromId],
      foreignColumns: [learnerNodes.learnerId, learnerNodes.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "graph_edges_to_fk",
      columns: [table.learnerId, table.toId],
      foreignColumns: [learnerNodes.learnerId, learnerNodes.id],
    }).onDelete("cascade"),
    index("graph_edges_learner_from_kind_idx")
      .on(table.learnerId, table.fromId, table.kind)
      .where(sql`t_invalid IS NULL`),
    index("graph_edges_learner_to_kind_idx")
      .on(table.learnerId, table.toId, table.kind)
      .where(sql`t_invalid IS NULL`),
    index("graph_edges_learner_to_kn_kind_idx")
      .on(table.learnerId, table.toKnId, table.kind)
      .where(sql`t_invalid IS NULL`),
    // Open holds per learner, newest first (graph/holds.ts orders by t_valid DESC, id).
    index("graph_edges_learner_kind_valid_open_idx")
      .on(table.learnerId, table.kind, table.tValid.desc(), table.id)
      .where(sql`t_invalid IS NULL`),
    index("graph_edges_source_event_id_idx").on(table.sourceEventId),
  ],
);
