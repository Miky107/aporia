import { sql } from "drizzle-orm";
import { check, foreignKey, index, real, text, unique, uuid } from "drizzle-orm/pg-core";
import { timestampTz } from "../_shared/columns";
import { graph } from "../_shared/pg-schemas";
import { events } from "../interaction/events";
import { learners } from "../learner/learners";
import { learnerNodes } from "./nodes";

// Links between two concepts of the same learner (ADR-036 decision 2). Written only by the projector
// that folds link.suggested / link.confirmed / link.rejected. Rejections stay: the unique pair key below
// stops the same pair from being suggested again.
export const learnerConceptLinks = graph.table(
  "concept_links",
  {
    // Deterministic from the suggesting event, so a replay reproduces the same row.
    id: uuid("id").primaryKey(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    nodeAId: uuid("node_a_id").notNull(),
    nodeBId: uuid("node_b_id").notNull(),
    relation: text("relation").notNull(),
    mapping: text("mapping"),
    status: text("status").notNull(),
    // Cosine similarity; NULL when a person proposed the link in conversation (origin = 'joint').
    score: real("score"),
    origin: text("origin").notNull(),
    suggestedEventId: text("suggested_event_id")
      .notNull()
      .references(() => events.id),
    decidedEventId: text("decided_event_id").references(() => events.id),
    recordedAt: timestampTz("recorded_at").notNull().defaultNow(),
    decidedAt: timestampTz("decided_at"),
  },
  (table) => [
    foreignKey({
      name: "graph_concept_links_node_a_fk",
      columns: [table.learnerId, table.nodeAId],
      foreignColumns: [learnerNodes.learnerId, learnerNodes.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "graph_concept_links_node_b_fk",
      columns: [table.learnerId, table.nodeBId],
      foreignColumns: [learnerNodes.learnerId, learnerNodes.id],
    }).onDelete("cascade"),
    unique("graph_concept_links_pair_relation_unique").on(
      table.learnerId,
      table.nodeAId,
      table.nodeBId,
      table.relation,
    ),
    check(
      "graph_concept_links_relation_check",
      sql`relation in ('same_concept', 'prerequisite', 'analogy', 'contrasts_with')`,
    ),
    check(
      "graph_concept_links_status_check",
      sql`status in ('suggested', 'confirmed', 'rejected')`,
    ),
    check("graph_concept_links_origin_check", sql`origin in ('system', 'joint')`),
    check("graph_concept_links_distinct_nodes_check", sql`node_a_id <> node_b_id`),
    check(
      "graph_concept_links_symmetric_order_check",
      sql`relation not in ('same_concept', 'contrasts_with') or node_a_id < node_b_id`,
    ),
    check(
      "graph_concept_links_analogy_mapping_check",
      sql`relation <> 'analogy' or (mapping is not null and btrim(mapping) <> '')`,
    ),
    check(
      "graph_concept_links_score_check",
      sql`(score is null or (score >= -1 and score <= 1)) and (origin <> 'joint' or score is null)`,
    ),
    index("graph_concept_links_learner_status_idx").on(
      table.learnerId,
      table.status,
      table.recordedAt.desc(),
    ),
    index("graph_concept_links_learner_node_b_idx").on(table.learnerId, table.nodeBId),
    index("graph_concept_links_suggested_event_id_idx").on(table.suggestedEventId),
  ],
);
