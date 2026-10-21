import { sql } from "drizzle-orm";
import { check, index, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { learners } from "../learner/learners";
import { threads } from "./threads";

export const SLOW_LAYER_CODE_MAX = 8000;
export const SLOW_LAYER_CONCEPT_MAX = 200;

// Slow layers (ADR-018): sandboxed drawing code written after a catalog gap, served once checked to the slow-layer
// frame by its sandbox_ref. moment_id is the tutor's public moment id as the stream announced it, so it carries no FK;
// turn_id is the turn that wrote the layer, the envelope turnId of its catalog.gap.
// gap_reported_at marks the one catalog.gap the learner may raise against the layer.
export const slowLayers = interaction.table(
  "slow_layers",
  {
    id: uuidPrimaryKey(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").notNull(),
    momentId: text("moment_id").notNull(),
    turnId: text("turn_id").notNull(),
    sandboxRef: uuid("sandbox_ref").notNull(),
    kind: text("kind").notNull(),
    code: text("code").notNull(),
    concept: text("concept").notNull(),
    gapReportedAt: timestampTz("gap_reported_at"),
    createdAt: createdAtColumn(),
  },
  (t) => [
    uniqueIndex("slow_layers_sandbox_ref_unique").on(t.sandboxRef),
    index("slow_layers_learner_thread_idx").on(t.learnerId, t.threadId),
    check("slow_layers_kind_check", sql`${t.kind} in ('canvas', 'svg')`),
    check(
      "slow_layers_code_check",
      sql`length(${t.code}) between 1 and ${sql.raw(String(SLOW_LAYER_CODE_MAX))}`,
    ),
    check(
      "slow_layers_concept_check",
      sql`length(${t.concept}) <= ${sql.raw(String(SLOW_LAYER_CONCEPT_MAX))}`,
    ),
  ],
);
