import { type SQL, eq } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { AporiaDb } from "../../../client";
import type { FieldCipher } from "../../../crypto/field-cipher";
import { invocations } from "../../../schema/ai/invocations";
import { learnerEdges } from "../../../schema/graph/edges";
import { projectionCursor } from "../../../schema/graph/cursor";
import { graphFrontier } from "../../../schema/graph/frontier";
import { graphMastery } from "../../../schema/graph/mastery";
import { learnerNodes } from "../../../schema/graph/nodes";
import { momentPins } from "../../../schema/interaction/moment_pins";
import { assessmentEvidence } from "../../../schema/learner/assessment_evidence";
import { graphNodes } from "../../../schema/project/graph_nodes";
import { type AporiaTx, withLearnerScope } from "../../_shared/scope";
import type { ErasureReport, ErasureRepository } from "../../ports/erasure-repository";

interface Target {
  readonly name: string;
  readonly table: PgTable;
  readonly learnerId: PgColumn;
}

// Order matters: children before parents (edges before nodes, nodes before the invocations they cite).
const TARGETS: readonly Target[] = [
  { name: "graph.frontier", table: graphFrontier, learnerId: graphFrontier.learnerId },
  { name: "graph.mastery", table: graphMastery, learnerId: graphMastery.learnerId },
  { name: "graph.edges", table: learnerEdges, learnerId: learnerEdges.learnerId },
  { name: "graph.nodes", table: learnerNodes, learnerId: learnerNodes.learnerId },
  { name: "interaction.moment_pins", table: momentPins, learnerId: momentPins.learnerId },
  { name: "learner.assessment_evidence", table: assessmentEvidence, learnerId: assessmentEvidence.learnerId },
  { name: "graph.projection_cursor", table: projectionCursor, learnerId: projectionCursor.learnerId },
  { name: "ai.invocations", table: invocations, learnerId: invocations.learnerId },
];

async function deleteFrom(tx: AporiaTx, target: Target, learnerId: string): Promise<number> {
  const where: SQL = eq(target.learnerId, learnerId);
  const result = await tx.delete(target.table).where(where);
  return result.count;
}

async function eraseAll(tx: AporiaTx, learnerId: string): Promise<Record<string, number>> {
  const deleted: Record<string, number> = {};
  for (const target of TARGETS) {
    deleted[target.name] = await deleteFrom(tx, target, learnerId);
  }
  // project.graph_nodes carries FKs from claims and experiments, so it is kept and only its vectors go.
  const cleared = await tx.update(graphNodes).set({ embedding: null }).where(eq(graphNodes.learnerId, learnerId));
  deleted["project.graph_nodes.embedding"] = cleared.count;
  return deleted;
}

export function createDrizzleErasureRepository(db: AporiaDb, cipher: FieldCipher): ErasureRepository {
  return {
    eraseLearner: async (learnerId): Promise<ErasureReport> => {
      const deleted = await withLearnerScope(db, learnerId, (tx) => eraseAll(tx, learnerId));
      await cipher.shred(learnerId);
      return { deleted, shredded: true };
    },
  };
}
