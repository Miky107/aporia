import { and, asc, desc, eq, inArray, isNotNull, lte } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { graphFrontier } from "../../../schema/graph/frontier";
import { graphMastery } from "../../../schema/graph/mastery";
import type { MasteryState } from "../../../projections/types";
import { ensureConceptNode, readLearningMetrics } from "./concept-mastery";
import { firstOrNull } from "../../_shared/rows";
import { withLearnerScope } from "../../_shared/scope";
import { LIMITS } from "../../_shared/validation";
import type { FrontierEntry, Mastery, MasteryRepository } from "../../ports/mastery-repository";

type MasteryRow = typeof graphMastery.$inferSelect;

export function toMastery(row: MasteryRow): Mastery {
  return {
    knId: row.knId,
    alpha: row.alpha,
    beta: row.beta,
    estimate: row.estimate ?? row.alpha / (row.alpha + row.beta),
    uncertainty: row.uncertainty ?? 0,
    state: row.state as MasteryState,
    counts: row.counts,
    lastReviewAt: row.lastReviewAt,
    nextReviewAt: row.nextReviewAt,
    intervalDays: row.intervalDays,
    updatedAt: row.updatedAt,
  };
}

const cap = (limit: number): number => Math.min(LIMITS.listPage, Math.max(1, Math.trunc(limit)));

function readReviewQueue(
  db: AporiaDriverDb,
  learnerId: string,
  now: Date,
  limit: number,
): Promise<Mastery[]> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select()
      .from(graphMastery)
      .where(
        and(
          eq(graphMastery.learnerId, learnerId),
          isNotNull(graphMastery.nextReviewAt),
          lte(graphMastery.nextReviewAt, now),
        ),
      )
      .orderBy(asc(graphMastery.nextReviewAt))
      .limit(cap(limit));
    return rows.map(toMastery);
  });
}

function readFrontier(
  db: AporiaDriverDb,
  learnerId: string,
  contractId: string,
  limit: number,
): Promise<FrontierEntry[]> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select()
      .from(graphFrontier)
      .where(and(eq(graphFrontier.learnerId, learnerId), eq(graphFrontier.contractId, contractId)))
      .orderBy(desc(graphFrontier.score))
      .limit(cap(limit));
    return rows.map((row) => ({
      knId: row.knId,
      score: row.score,
      stretch: row.stretch,
      reason: row.reason,
    }));
  });
}

export function createDrizzleMasteryRepository(db: AporiaDriverDb): MasteryRepository {
  return {
    get: (learnerId, knId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(graphMastery)
          .where(and(eq(graphMastery.learnerId, learnerId), eq(graphMastery.knId, knId)))
          .limit(1);
        const row = firstOrNull(rows);
        return row === null ? null : toMastery(row);
      }),

    listByKns: (learnerId, knIds) =>
      withLearnerScope(db, learnerId, async (tx) => {
        if (knIds.length === 0) {
          return [];
        }
        const rows = await tx
          .select()
          .from(graphMastery)
          .where(
            and(
              eq(graphMastery.learnerId, learnerId),
              inArray(graphMastery.knId, knIds.slice(0, LIMITS.listPage)),
            ),
          );
        return rows.map(toMastery);
      }),

    reviewQueue: (learnerId, now, limit) => readReviewQueue(db, learnerId, now, limit),

    frontier: (learnerId, contractId, limit) => readFrontier(db, learnerId, contractId, limit),

    ensureConcept: (learnerId, conceptKey, title) =>
      ensureConceptNode(db, learnerId, conceptKey, title),
    learningMetrics: (learnerId) => readLearningMetrics(db, learnerId),
  };
}
