import { type SQL, and, eq, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { reviewItems } from "../../../schema/interaction/review_items";
import { erasures } from "../../../schema/security/privacy";
import { requireRow } from "../../_shared/rows";
import { type AporiaTx, withLearnerScope, withUserScope } from "../../_shared/scope";
import type { ThreadErasureInput, ThreadErasureOutcome } from "../../ports/erasure-repository";
import { type Step, deleteWhere, runSteps } from "./account-erasure-steps";
import { eraseThreadDerivedRows } from "./thread-erasure";
import { findLearnerId } from "./learner-lookup";
import { executeRows } from "../../../driver/result";

// Thread-scoped purge (ADR-025, privacy thread erasure). Removes one thread's events, moments and dependent rows and the
// thread row. Other threads, other learners and the account are untouched. The learner's key is not shredded: the events
// of the other threads still need it.

const threadSessions = (learnerId: string, threadId: string): SQL =>
  sql`SELECT id FROM interaction.sessions WHERE learner_id = ${learnerId} AND thread_id = ${threadId}`;
const threadEvents = (learnerId: string, threadId: string): SQL =>
  sql`SELECT id FROM interaction.events WHERE learner_id = ${learnerId} AND (thread_id = ${threadId} OR session_id IN (${threadSessions(learnerId, threadId)}))`;
const threadMoments = (threadId: string): SQL =>
  sql`SELECT id FROM interaction.moments WHERE thread_id = ${threadId}`;

// Clears a pointer column (a text reference to an event) instead of deleting the row that carries it.
function nullWhere(table: string, column: string, where: SQL): Step {
  return {
    label: `${table}.${column}_cleared`,
    query: sql`UPDATE ${sql.raw(table)} SET ${sql.raw(column)} = NULL WHERE ${where}`,
  };
}

// Derived and thread-keyed rows, children before parents, all before the append-only events and moments. Activities
// precede moments (activities.moment_id), and decisions and learning attempts precede activities.
function threadChildSteps(learnerId: string, threadId: string): readonly Step[] {
  const sessions = threadSessions(learnerId, threadId);
  const events = threadEvents(learnerId, threadId);
  const moments = threadMoments(threadId);
  const activities = sql`SELECT id FROM interaction.activities WHERE session_id IN (${sessions})`;
  return [
    deleteWhere("interaction.notebook_entries", sql`thread_id = ${threadId}`),
    deleteWhere("interaction.review_items", sql`thread_id = ${threadId}`),
    deleteWhere("interaction.challenges", sql`thread_id = ${threadId}`),
    deleteWhere("interaction.slow_layers", sql`thread_id = ${threadId}`),
    deleteWhere("interaction.thread_summaries", sql`thread_id = ${threadId}`),
    deleteWhere("graph.edges", sql`learner_id = ${learnerId} AND source_event_id IN (${events})`),
    deleteWhere(
      "graph.nodes",
      sql`learner_id = ${learnerId} AND (thread_id = ${threadId} OR source_event_id IN (${events}))`,
    ),
    // Learner-wide projections keep their values; only the pointer to a deleted event goes.
    // TODO(privacy thread erasure): graph.mastery keeps values derived from the thread's events; recompute it without them.
    nullWhere(
      "graph.mastery",
      "last_event_id",
      sql`learner_id = ${learnerId} AND last_event_id IN (${events})`,
    ),
    nullWhere(
      "graph.projection_cursor",
      "last_event_id",
      sql`learner_id = ${learnerId} AND last_event_id IN (${events})`,
    ),
    nullWhere(
      "interaction.notebook_cursors",
      "last_event_id",
      sql`learner_id = ${learnerId} AND last_event_id IN (${events})`,
    ),
    deleteWhere(
      "ai.invocations",
      sql`learner_id = ${learnerId} AND (session_id IN (${sessions}) OR event_id IN (${events}))`,
    ),
    deleteWhere(
      "learner.assessment_evidence",
      sql`learner_id = ${learnerId} AND (thread_id = ${threadId} OR session_id IN (${sessions}) OR event_id IN (${events}) OR moment_id IN (${moments}) OR activity_id IN (${activities}))`,
    ),
    deleteWhere("interaction.moment_pins", sql`thread_id = ${threadId}`),
    deleteWhere(
      "interaction.reflections",
      sql`session_id IN (${sessions}) OR from_event_id IN (${events}) OR to_event_id IN (${events})`,
    ),
    deleteWhere("interaction.tool_executions", sql`session_id IN (${sessions})`),
    deleteWhere("interaction.annotations", sql`moment_id IN (${moments})`),
    deleteWhere("interaction.decisions", sql`session_id IN (${sessions})`),
    deleteWhere(
      "learner.learning_attempts",
      sql`learner_id = ${learnerId} AND activity_id IN (${activities})`,
    ),
    deleteWhere("interaction.activities", sql`session_id IN (${sessions})`),
    // Project graph nodes are kept (claims, experiments and artifacts reference them); the thread link, the vector and the text go.
    {
      label: "project.graph_nodes.thread_scrubbed",
      query: sql`UPDATE project.graph_nodes SET thread_id = NULL, embedding = NULL, title = '', body = NULL, provenance = NULL WHERE learner_id = ${learnerId} AND thread_id = ${threadId}`,
    },
  ];
}

// Sessions reference the thread, events and moments, so they go after the events; the thread row goes last.
function threadRootSteps(learnerId: string, threadId: string): readonly Step[] {
  return [
    deleteWhere("interaction.sessions", sql`learner_id = ${learnerId} AND thread_id = ${threadId}`),
    deleteWhere("interaction.threads", sql`learner_id = ${learnerId} AND id = ${threadId}`),
  ];
}

async function setScope(
  tx: AporiaTx,
  setting: "app.user_id" | "app.learner_id",
  value: string,
): Promise<void> {
  await tx.execute(sql`SELECT set_config(${setting}, ${value}, true)`);
}

// Locks the thread's audit row against a concurrent cancel. False when it is not pending for this account and thread.
async function lockPendingThreadErasure(tx: AporiaTx, input: ThreadErasureInput): Promise<boolean> {
  const rows = await tx
    .select({ id: erasures.id })
    .from(erasures)
    .where(
      and(
        eq(erasures.id, input.erasureId),
        eq(erasures.userId, input.userId),
        eq(erasures.scope, "thread"),
        eq(erasures.targetId, input.threadId),
        eq(erasures.status, "pending"),
      ),
    )
    .for("update");
  return rows.length === 1;
}

// Review answers are append-only: the eraser function deletes them for the thread's review items, which the caller reads
// (aporia_app sees review_items; the eraser role does not).
async function eraseThreadReviewAnswers(
  tx: AporiaTx,
  learnerId: string,
  threadId: string,
  deleted: Record<string, number>,
): Promise<void> {
  const items = await tx
    .select({ id: reviewItems.id })
    .from(reviewItems)
    .where(and(eq(reviewItems.learnerId, learnerId), eq(reviewItems.threadId, threadId)));
  let removed = 0;
  if (items.length > 0) {
    const ids = sql.join(
      items.map((item) => sql`${item.id}::uuid`),
      sql`, `,
    );
    const rows = await executeRows<{ removed: number }>(
      tx,
      sql`SELECT security.erase_thread_review_answers(${learnerId}::uuid, ARRAY[${ids}]::uuid[])::int AS removed`,
    );
    removed = requireRow(rows, "thread review answer erasure").removed;
  }
  deleted["interaction.review_answers"] = removed;
}

// security.erase_thread_append_only removes the thread's moments (after clearing threads.last_moment_id) and its events.
// It needs app.learner_id set to this learner, which the caller's transaction has done.
async function eraseThreadAppendOnly(
  tx: AporiaTx,
  learnerId: string,
  threadId: string,
  deleted: Record<string, number>,
): Promise<void> {
  const rows = await executeRows<{ moments: number; events: number }>(
    tx,
    sql`SELECT moments_erased::int AS moments, events_erased::int AS events FROM security.erase_thread_append_only(${learnerId}::uuid, ${threadId}::uuid)`,
  );
  const counts = requireRow(rows, "thread append-only erasure");
  deleted["interaction.moments"] = counts.moments;
  deleted["interaction.events"] = counts.events;
}

// Everything the thread owns, in the order the foreign keys require. Runs with app.learner_id set to this learner.
async function purgeThreadRows(
  tx: AporiaTx,
  learnerId: string,
  threadId: string,
  deleted: Record<string, number>,
): Promise<void> {
  await setScope(tx, "app.learner_id", learnerId);
  const derived = await eraseThreadDerivedRows(tx, learnerId, threadId);
  deleted["learner.coverage_marks"] = derived.coverageMarks;
  deleted["learner.thread_curriculum_versions"] = derived.curriculumVersions;
  deleted["graph.concept_links"] = derived.conceptLinks;
  await eraseThreadReviewAnswers(tx, learnerId, threadId, deleted);
  await runSteps(tx, threadChildSteps(learnerId, threadId), deleted);
  await eraseThreadAppendOnly(tx, learnerId, threadId, deleted);
  await runSteps(tx, threadRootSteps(learnerId, threadId), deleted);
}

// The audit row keeps counts only: user and target identifiers are cleared (ADR-025), as in the account purge.
async function markCompleted(
  tx: AporiaTx,
  input: ThreadErasureInput,
  deleted: Record<string, number>,
): Promise<void> {
  await tx
    .update(erasures)
    .set({
      userId: null,
      targetId: null,
      status: "completed",
      scopeHash: input.scopeHash,
      completedAt: input.now,
      report: deleted,
    })
    .where(eq(erasures.id, input.erasureId));
}

// One transaction carrying app.user_id (to lock the tombstone) and app.learner_id (to purge). Any throw rolls it back.
async function runThreadPurge(
  tx: AporiaTx,
  input: ThreadErasureInput,
): Promise<Record<string, number> | null> {
  await setScope(tx, "app.user_id", input.userId);
  if (!(await lockPendingThreadErasure(tx, input))) {
    return null;
  }
  const deleted: Record<string, number> = {};
  const learnerId = await findLearnerId(tx, input.userId);
  if (learnerId !== null) {
    await purgeThreadRows(tx, learnerId, input.threadId, deleted);
  }
  await markCompleted(tx, input, deleted);
  return deleted;
}

// Purges one thread under its pending tombstone. Returns skipped when the tombstone is not pending for this account.
export async function purgeThread(
  db: AporiaDriverDb,
  input: ThreadErasureInput,
): Promise<ThreadErasureOutcome> {
  const deleted = await db.transaction((tx) => runThreadPurge(tx, input));
  if (deleted === null) {
    return { status: "skipped" };
  }
  return { status: "completed", deleted };
}

// Rows-only variant for the persistence port: no tombstone, the learner is resolved from the account. Used by the memory
// parity path and by callers that already hold the account's authority.
export async function eraseThreadRows(
  db: AporiaDriverDb,
  userId: string,
  threadId: string,
): Promise<Record<string, number>> {
  const learnerId = await withUserScope(db, userId, (tx) => findLearnerId(tx, userId));
  if (learnerId === null) {
    return {};
  }
  return withLearnerScope(db, learnerId, async (tx) => {
    const deleted: Record<string, number> = {};
    await purgeThreadRows(tx, learnerId, threadId, deleted);
    return deleted;
  });
}
