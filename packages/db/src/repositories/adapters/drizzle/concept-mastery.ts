import { desc, eq, sql } from "drizzle-orm";
import {
  learningMetrics,
  type EvidenceOutcome,
  type LearningMetrics,
  type MetricEvidence,
} from "@aporia/graph";
import type { AporiaDriverDb } from "../../../client";
import { uuidv5 } from "../../../projections/ids";
import { knowledgeNodes } from "../../../schema/knowledge/knowledge_nodes";
import { assessmentEvidence } from "../../../schema/learner/assessment_evidence";
import { withLearnerScope } from "../../_shared/scope";

const TITLE_MAX = 200;
/** Newest evidence rows the outcome metrics read; older rows stop counting rather than slowing the read. */
export const METRICS_EVIDENCE_MAX = 5_000;
const OUTCOMES: readonly EvidenceOutcome[] = ["consistent", "partial", "tension", "inconclusive"];

/** Stable per learner and key, so a replayed event names the same node and a second ensure inserts nothing. */
export function conceptKnId(learnerId: string, conceptKey: string): string {
  return uuidv5(`concept:${learnerId}:${conceptKey}`);
}

/**
 * The knowledge node a learner's concept key maps to, created on first use. graph.mastery and the evidence projection
 * key on knowledge nodes; a worked concept has no curated node, so the learner owns one (created_by, erased with the
 * account). Inserting needs the user scope too: the knowledge_nodes policy checks created_by against app.user_id.
 */
export function ensureConceptNode(
  db: AporiaDriverDb,
  learnerId: string,
  conceptKey: string,
  title: string,
): Promise<string> {
  const id = conceptKnId(learnerId, conceptKey);
  return withLearnerScope(db, learnerId, async (tx) => {
    await tx.execute(sql`SELECT set_config('app.user_id', ${learnerId}, true)`);
    await tx
      .insert(knowledgeNodes)
      .values({
        id,
        type: "concept",
        title: title.slice(0, TITLE_MAX),
        origin: "learner",
        createdBy: learnerId,
      })
      .onConflictDoNothing({ target: knowledgeNodes.id });
    return id;
  });
}

type EvidenceSelect = Pick<
  typeof assessmentEvidence.$inferSelect,
  "knIds" | "kind" | "outcome" | "weight" | "confidence" | "helpLevel" | "createdAt"
>;

function metricRows(row: EvidenceSelect): MetricEvidence[] {
  const outcome = OUTCOMES.find((candidate) => candidate === row.outcome);
  if (outcome === undefined) return [];
  return row.knIds.map((knId) => ({
    knId,
    kind: row.kind,
    outcome,
    weight: row.weight ?? 1,
    confidence: row.confidence ?? 1,
    helpLevel: row.helpLevel ?? 0,
    at: row.createdAt,
  }));
}

/** retention_7d, retention_30d and transfer_ratio (contracts/metrics.yaml) of one learner, from assessment_evidence. */
export function readLearningMetrics(
  db: AporiaDriverDb,
  learnerId: string,
): Promise<LearningMetrics> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select({
        knIds: assessmentEvidence.knIds,
        kind: assessmentEvidence.kind,
        outcome: assessmentEvidence.outcome,
        weight: assessmentEvidence.weight,
        confidence: assessmentEvidence.confidence,
        helpLevel: assessmentEvidence.helpLevel,
        createdAt: assessmentEvidence.createdAt,
      })
      .from(assessmentEvidence)
      .where(eq(assessmentEvidence.learnerId, learnerId))
      .orderBy(desc(assessmentEvidence.createdAt))
      .limit(METRICS_EVIDENCE_MAX);
    return learningMetrics(rows.flatMap(metricRows));
  });
}
