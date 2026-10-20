import { and, asc, desc, eq, isNotNull, lte } from "drizzle-orm";
import type { DueRow, FrontierRow } from "@aporia/graph";
import type { AporiaTx } from "../repositories/_shared/scope";
import { graphFrontier } from "../schema/graph/frontier";
import { graphMastery } from "../schema/graph/mastery";
import { knowledgeNodes } from "../schema/knowledge/knowledge_nodes";
import { toMasteryState } from "./mapping";

// Index range scan on (learner, contract, score desc) plus PK lookups into mastery and the shared titles.
export async function frontierRows(
  tx: AporiaTx,
  learnerId: string,
  contractId: string,
  k: number,
): Promise<FrontierRow[]> {
  const rows = await tx
    .select({
      knId: graphFrontier.knId,
      title: knowledgeNodes.title,
      score: graphFrontier.score,
      stretch: graphFrontier.stretch,
      reason: graphFrontier.reason,
      state: graphMastery.state,
      estimate: graphMastery.estimate,
      updatedAt: graphMastery.updatedAt,
      intervalDays: graphMastery.intervalDays,
    })
    .from(graphFrontier)
    .innerJoin(knowledgeNodes, eq(knowledgeNodes.id, graphFrontier.knId))
    .leftJoin(
      graphMastery,
      and(
        eq(graphMastery.learnerId, graphFrontier.learnerId),
        eq(graphMastery.knId, graphFrontier.knId),
      ),
    )
    .where(and(eq(graphFrontier.learnerId, learnerId), eq(graphFrontier.contractId, contractId)))
    .orderBy(desc(graphFrontier.score), asc(graphFrontier.knId))
    .limit(k);
  return rows.map((row): FrontierRow => ({
    knId: row.knId,
    title: row.title,
    state: row.state === null ? "not_introduced" : toMasteryState(row.state),
    estimate: row.estimate ?? 0.5,
    score: row.score,
    stretch: row.stretch,
    reason: row.reason,
    lastTouchedAt: row.updatedAt,
    intervalDays: row.intervalDays,
  }));
}

// Partial index (learner, next_review_at) WHERE next_review_at IS NOT NULL, oldest due first.
export async function dueRows(
  tx: AporiaTx,
  learnerId: string,
  now: Date,
  k: number,
): Promise<DueRow[]> {
  const rows = await tx
    .select({
      knId: graphMastery.knId,
      title: knowledgeNodes.title,
      dueSince: graphMastery.nextReviewAt,
    })
    .from(graphMastery)
    .innerJoin(knowledgeNodes, eq(knowledgeNodes.id, graphMastery.knId))
    .where(
      and(
        eq(graphMastery.learnerId, learnerId),
        isNotNull(graphMastery.nextReviewAt),
        lte(graphMastery.nextReviewAt, now),
      ),
    )
    .orderBy(asc(graphMastery.nextReviewAt), asc(graphMastery.knId))
    .limit(k);
  return rows.flatMap((row) =>
    row.dueSince === null ? [] : [{ knId: row.knId, title: row.title, dueSince: row.dueSince }],
  );
}
