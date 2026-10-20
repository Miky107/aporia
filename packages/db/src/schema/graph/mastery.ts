import { sql } from "drizzle-orm";
import { index, jsonb, primaryKey, real, text, uuid } from "drizzle-orm/pg-core";
import { timestampTz } from "../_shared/columns";
import { graph } from "../_shared/pg-schemas";
import { events } from "../interaction/events";
import { knowledgeNodes } from "../knowledge/knowledge_nodes";
import { learners } from "../learner/learners";

export type MasteryCounts = Record<string, number>;

// Single mastery model (R-10 section 3.1): a Beta posterior over ADR-008 weighted evidence.
// estimate and uncertainty are derived by PostgreSQL from alpha and beta, so they can never drift.
export const graphMastery = graph.table(
  "mastery",
  {
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    knId: uuid("kn_id")
      .notNull()
      .references(() => knowledgeNodes.id),
    alpha: real("alpha").notNull().default(1),
    beta: real("beta").notNull().default(1),
    estimate: real("estimate").generatedAlwaysAs(sql`alpha / (alpha + beta)`),
    uncertainty: real("uncertainty").generatedAlwaysAs(
      sql`sqrt((alpha * beta)::double precision / (((alpha + beta) * (alpha + beta) * (alpha + beta + 1))::double precision))`,
    ),
    state: text("state").notNull().default("not_introduced"),
    counts: jsonb("counts").$type<MasteryCounts>().notNull().default({}),
    lastTransferAt: timestampTz("last_transfer_at"),
    lastReviewAt: timestampTz("last_review_at"),
    nextReviewAt: timestampTz("next_review_at"),
    intervalDays: real("interval_days"),
    helpProfile: jsonb("help_profile").$type<Record<string, number>>(),
    // NULL only for rows migrated from the legacy models, until the next evidence arrives.
    lastEventId: text("last_event_id").references(() => events.id),
    updatedAt: timestampTz("updated_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.learnerId, table.knId] }),
    index("graph_mastery_learner_next_review_idx")
      .on(table.learnerId, table.nextReviewAt)
      .where(sql`next_review_at IS NOT NULL`),
  ],
);
