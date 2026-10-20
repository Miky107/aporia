import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type {
  EvidenceOutcome,
  EvidenceRow,
  MasteryRow,
  MomentRow,
  PrereqState,
} from "@aporia/graph";
import type { AporiaTx } from "../repositories/_shared/scope";
import { graphMastery } from "../schema/graph/mastery";
import { moments } from "../schema/interaction/moments";
import { assessmentEvidence } from "../schema/learner/assessment_evidence";
import { prereqClosure } from "../schema/knowledge/prereq_closure";
import { toGraphMastery } from "./mapping";

const OUTCOMES: readonly EvidenceOutcome[] = ["consistent", "partial", "tension", "inconclusive"];

// (learner, thread, created_at desc) index; the first concept of each row is its headline.
export async function recentEvidenceRows(
  tx: AporiaTx,
  learnerId: string,
  threadId: string,
  k: number,
): Promise<EvidenceRow[]> {
  const rows = await tx
    .select({
      knIds: assessmentEvidence.knIds,
      kind: assessmentEvidence.kind,
      outcome: assessmentEvidence.outcome,
      at: assessmentEvidence.createdAt,
    })
    .from(assessmentEvidence)
    .where(
      and(eq(assessmentEvidence.learnerId, learnerId), eq(assessmentEvidence.threadId, threadId)),
    )
    .orderBy(desc(assessmentEvidence.createdAt), desc(assessmentEvidence.id))
    .limit(k);
  return rows.flatMap((row): EvidenceRow[] => {
    const outcome = OUTCOMES.find((candidate) => candidate === row.outcome);
    const knId = row.knIds[0];
    return outcome === undefined || knId === undefined
      ? []
      : [{ knId, kind: row.kind, outcome, at: row.at }];
  });
}

// Unique (thread_id, fig_number); newest figure first.
export async function recentMomentRows(
  tx: AporiaTx,
  threadId: string,
  k: number,
): Promise<MomentRow[]> {
  return tx
    .select({ momentId: moments.id, figNumber: moments.figNumber, title: moments.title })
    .from(moments)
    .where(eq(moments.threadId, threadId))
    .orderBy(desc(moments.figNumber))
    .limit(k);
}

// Reads the materialised closure (never recurses): one range scan on (descendant, depth), PK joins to mastery.
export interface ChainQuery {
  readonly learnerId: string;
  readonly knId: string;
  readonly maxDepth: number;
  readonly k: number;
}

export async function prereqChainRows(
  tx: AporiaTx,
  { learnerId, knId, maxDepth, k }: ChainQuery,
): Promise<PrereqState[]> {
  const rows = await tx
    .select({
      knId: prereqClosure.ancestor,
      depth: prereqClosure.depth,
      estimate: graphMastery.estimate,
      recentTension: sql<number | null>`(${graphMastery.counts} ->> 'recentTension')::real`,
      touchedAt: graphMastery.updatedAt,
    })
    .from(prereqClosure)
    .leftJoin(
      graphMastery,
      and(eq(graphMastery.learnerId, learnerId), eq(graphMastery.knId, prereqClosure.ancestor)),
    )
    .where(and(eq(prereqClosure.descendant, knId), sql`${prereqClosure.depth} <= ${maxDepth}`))
    .orderBy(prereqClosure.depth, prereqClosure.ancestor)
    .limit(k);
  return rows.map((row): PrereqState => ({
    knId: row.knId,
    depth: row.depth,
    estimate: row.estimate ?? 0.5,
    recentTension: row.recentTension ?? 0,
    touchedAt: row.touchedAt,
  }));
}

export async function masteryRows(
  tx: AporiaTx,
  learnerId: string,
  knIds: readonly string[],
): Promise<MasteryRow[]> {
  if (knIds.length === 0) {
    return [];
  }
  const rows = await tx
    .select()
    .from(graphMastery)
    .where(and(eq(graphMastery.learnerId, learnerId), inArray(graphMastery.knId, [...knIds])));
  return rows.map(toGraphMastery);
}
