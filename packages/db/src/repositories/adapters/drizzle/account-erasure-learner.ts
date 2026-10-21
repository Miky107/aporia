import { type SQL, sql } from "drizzle-orm";
import { requireRow } from "../../_shared/rows";
import type { AporiaTx } from "../../_shared/scope";
import {
  type Step,
  deleteWhere,
  learnerMoments,
  learnerSessions,
  runSteps,
} from "./account-erasure-steps";
import { executeRows } from "../../../driver/result";

const byLearner = (learnerId: string): SQL => sql`learner_id = ${learnerId}`;

// Review answers are append-only; only the eraser function may delete them, and it must run before review_items.
export async function eraseReviewAnswers(
  tx: AporiaTx,
  learnerId: string,
  counts: Record<string, number>,
): Promise<void> {
  const rows = await executeRows<{ removed: number }>(
    tx,
    sql`SELECT security.erase_learner_review_answers(${learnerId}::uuid)::int AS removed`,
  );
  counts["interaction.review_answers"] = requireRow(rows, "review answer erasure").removed;
}

// Derived rows that reference events, moments, sessions or activities. Children first: edges and concept links before
// nodes, nodes before invocations, decisions and learning attempts before activities, activities before moments.
export function beforeAppendOnlySteps(learnerId: string): readonly Step[] {
  const sessions = learnerSessions(learnerId);
  const moments = learnerMoments(learnerId);
  return [
    deleteWhere("learner.coverage_marks", byLearner(learnerId)),
    deleteWhere("graph.edges", byLearner(learnerId)),
    deleteWhere("graph.concept_links", byLearner(learnerId)),
    deleteWhere("graph.frontier", byLearner(learnerId)),
    deleteWhere("graph.mastery", byLearner(learnerId)),
    deleteWhere("graph.projection_cursor", byLearner(learnerId)),
    deleteWhere("graph.nodes", byLearner(learnerId)),
    deleteWhere("ai.invocations", byLearner(learnerId)),
    deleteWhere("learner.assessment_evidence", byLearner(learnerId)),
    deleteWhere("interaction.moment_pins", byLearner(learnerId)),
    deleteWhere("interaction.reflections", sql`session_id IN (${sessions})`),
    deleteWhere("interaction.tool_executions", sql`session_id IN (${sessions})`),
    deleteWhere("interaction.annotations", sql`moment_id IN (${moments})`),
    deleteWhere("interaction.decisions", sql`session_id IN (${sessions})`),
    deleteWhere("learner.learning_attempts", byLearner(learnerId)),
    deleteWhere("interaction.activities", sql`session_id IN (${sessions})`),
    deleteWhere("interaction.notebook_entries", byLearner(learnerId)),
    deleteWhere("interaction.review_items", byLearner(learnerId)),
    deleteWhere("interaction.challenges", byLearner(learnerId)),
    deleteWhere("interaction.slow_layers", byLearner(learnerId)),
    deleteWhere("interaction.thread_summaries", byLearner(learnerId)),
    deleteWhere("learner.thread_curriculum_versions", byLearner(learnerId)),
    deleteWhere("interaction.notebook_cursors", byLearner(learnerId)),
    deleteWhere("learner.mastery_migration_orphans", byLearner(learnerId)),
    deleteWhere("learner.coverage_ledger", byLearner(learnerId)),
    deleteWhere("security.consents", byLearner(learnerId)),
  ];
}

// security.erase_learner_append_only removes the learner's moments (after clearing thread pointers) and events. It
// needs app.learner_id set to this learner, which the caller's transaction has done.
export async function eraseAppendOnly(
  tx: AporiaTx,
  learnerId: string,
  counts: Record<string, number>,
): Promise<void> {
  const rows = await executeRows<{ removed: number }>(
    tx,
    sql`SELECT security.erase_learner_append_only(${learnerId}::uuid)::int AS removed`,
  );
  counts["interaction.events_and_moments"] = requireRow(rows, "append-only erasure").removed;
}

// Sessions reference threads, learning contracts and projects, so they go before all three.
export function sessionSteps(learnerId: string): readonly Step[] {
  return [deleteWhere("interaction.sessions", byLearner(learnerId))];
}

// Project graph nodes reference threads, so they go after the project children and before the threads.
export function graphNodeSteps(learnerId: string): readonly Step[] {
  return [deleteWhere("project.graph_nodes", byLearner(learnerId))];
}

// Runs after the project-side rows that reference graph nodes are gone: threads and contracts must outlive their
// children, and the learner row goes last because every learner-keyed table references it. contract_scope has no
// DELETE grant for aporia_app (0004 revoked it), so its rows go by the ON DELETE CASCADE from learning_contracts.
export function afterGraphNodeSteps(learnerId: string): readonly Step[] {
  return [
    deleteWhere("interaction.threads", byLearner(learnerId)),
    deleteWhere("learner.learning_contracts", byLearner(learnerId)),
    deleteWhere("learner.learners", sql`id = ${learnerId}`),
  ];
}

export async function runBeforeAppendOnly(
  tx: AporiaTx,
  learnerId: string,
  counts: Record<string, number>,
): Promise<void> {
  await eraseReviewAnswers(tx, learnerId, counts);
  await runSteps(tx, beforeAppendOnlySteps(learnerId), counts);
}
