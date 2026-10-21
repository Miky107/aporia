import { type SQL, eq } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { AporiaDriverDb } from "../../../client";
import type { FieldCipher } from "../../../crypto/field-cipher";
import { invocations } from "../../../schema/ai/invocations";
import { learnerEdges } from "../../../schema/graph/edges";
import { projectionCursor } from "../../../schema/graph/cursor";
import { graphFrontier } from "../../../schema/graph/frontier";
import { graphMastery } from "../../../schema/graph/mastery";
import { learnerNodes } from "../../../schema/graph/nodes";
import { challenges } from "../../../schema/interaction/challenges";
import { momentPins } from "../../../schema/interaction/moment_pins";
import { notebookCursors } from "../../../schema/interaction/notebook_cursors";
import { notebookEntries } from "../../../schema/interaction/notebook_entries";
import { reviewItems } from "../../../schema/interaction/review_items";
import { threadSummaries } from "../../../schema/interaction/thread_summaries";
import { assessmentEvidence } from "../../../schema/learner/assessment_evidence";
import { graphNodes } from "../../../schema/project/graph_nodes";
import { type AporiaTx, withLearnerScope, withUserScope } from "../../_shared/scope";
import type {
  AuthErasureReport,
  ErasureReport,
  ErasureRepository,
} from "../../ports/erasure-repository";
import { eraseReviewAnswers } from "./account-erasure-learner";
import { eraseAccountRows } from "./account-erasure";
import { eraseAuthAccountRows } from "./auth-erasure-rows";
import { findLearnerId } from "./learner-lookup";
import { eraseThreadRows, purgeThread } from "./thread-erasure-purge";
import { rowCountOf } from "../../../driver/result";

export interface Target {
  readonly name: string;
  readonly table: PgTable;
  readonly learnerId: PgColumn;
}

// Order matters: children before parents (edges before nodes, nodes before the invocations they cite). Review answers
// are not listed: the append-only trigger rejects their DELETE, so eraseAll removes them through the eraser function.
export const TARGETS: readonly Target[] = [
  { name: "graph.frontier", table: graphFrontier, learnerId: graphFrontier.learnerId },
  { name: "graph.mastery", table: graphMastery, learnerId: graphMastery.learnerId },
  { name: "graph.edges", table: learnerEdges, learnerId: learnerEdges.learnerId },
  { name: "graph.nodes", table: learnerNodes, learnerId: learnerNodes.learnerId },
  {
    name: "interaction.notebook_entries",
    table: notebookEntries,
    learnerId: notebookEntries.learnerId,
  },
  {
    name: "interaction.notebook_cursors",
    table: notebookCursors,
    learnerId: notebookCursors.learnerId,
  },
  {
    name: "interaction.thread_summaries",
    table: threadSummaries,
    learnerId: threadSummaries.learnerId,
  },
  { name: "interaction.review_items", table: reviewItems, learnerId: reviewItems.learnerId },
  { name: "interaction.challenges", table: challenges, learnerId: challenges.learnerId },
  { name: "interaction.moment_pins", table: momentPins, learnerId: momentPins.learnerId },
  {
    name: "learner.assessment_evidence",
    table: assessmentEvidence,
    learnerId: assessmentEvidence.learnerId,
  },
  {
    name: "graph.projection_cursor",
    table: projectionCursor,
    learnerId: projectionCursor.learnerId,
  },
  { name: "ai.invocations", table: invocations, learnerId: invocations.learnerId },
];

async function deleteFrom(tx: AporiaTx, target: Target, learnerId: string): Promise<number> {
  const where: SQL = eq(target.learnerId, learnerId);
  const result = await tx.delete(target.table).where(where);
  return rowCountOf(result);
}

// Review answers are append-only; eraseReviewAnswers goes through the eraser function and runs before review_items.
async function eraseAll(tx: AporiaTx, learnerId: string): Promise<Record<string, number>> {
  const deleted: Record<string, number> = {};
  await eraseReviewAnswers(tx, learnerId, deleted);
  for (const target of TARGETS) {
    deleted[target.name] = await deleteFrom(tx, target, learnerId);
  }
  // project.graph_nodes carries FKs from claims and experiments, so it is kept and only its vectors go.
  const cleared = await tx
    .update(graphNodes)
    .set({ embedding: null })
    .where(eq(graphNodes.learnerId, learnerId));
  deleted["project.graph_nodes.embedding"] = rowCountOf(cleared);
  return deleted;
}

async function eraseLearnerRows(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
): Promise<ErasureReport> {
  const deleted = await withLearnerScope(db, learnerId, (tx) => eraseAll(tx, learnerId));
  await cipher.shred(learnerId);
  return { deleted, shredded: true };
}

export function createDrizzleErasureRepository(
  db: AporiaDriverDb,
  cipher: FieldCipher,
): ErasureRepository {
  return {
    // eraseLearner does not call security.erase_learner_append_only. That function deletes the learner's events and
    // moments, which needs every dependent gone first (sessions, threads, annotations, activities, reflections, concept
    // links). Only the account purge removes that chain, so this path leaves the append-only rows to the key shred.
    eraseLearner: (learnerId) => eraseLearnerRows(db, cipher, learnerId),
    // The persistence port speaks in account ids; learner.learners.id is a different key, resolved here.
    eraseLearnerOfAccount: async (userId): Promise<ErasureReport> => {
      const learnerId = await withUserScope(db, userId, (tx) => findLearnerId(tx, userId));
      return learnerId === null
        ? { deleted: {}, shredded: false }
        : eraseLearnerRows(db, cipher, learnerId);
    },
    eraseAuthAccount: (userId): Promise<AuthErasureReport> => eraseAuthAccountRows(db, userId),
    eraseAccount: (input) => eraseAccountRows(db, cipher, input),
    purgeThread: (input) => purgeThread(db, input),
    eraseThreadRows: (userId, threadId) => eraseThreadRows(db, userId, threadId),
  };
}
