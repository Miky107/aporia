import type { PrereqState } from "../closure/types.js";
import type { KnId, MasteryRow } from "../mastery/types.js";
import type { DueRow, EvidenceRow, FrontierRow, MisconceptionRow, MomentRow } from "./models.js";

// Bounded, index-backed reads. Every method takes its limit `k`; none can return more than k rows
// and none loads the graph. The first six are exactly the planner-excerpt queries (R-10 section 3.7).
export interface GraphReader {
  // graph.frontier by (learner, contract, score desc).
  frontier(learnerId: string, contractId: string, k: number): Promise<readonly FrontierRow[]>;
  // Partial index on next_review_at.
  due(learnerId: string, now: Date, k: number): Promise<readonly DueRow[]>;
  // Valid `holds` edges, newest first.
  openMisconceptions(learnerId: string, k: number): Promise<readonly MisconceptionRow[]>;
  // assessment_evidence by (learner, thread, created_at desc).
  recentEvidence(learnerId: string, threadId: string, k: number): Promise<readonly EvidenceRow[]>;
  // prereq_closure (depth <= maxDepth) joined with mastery, nearest first.
  prereqChain(learnerId: string, knId: KnId, maxDepth: number, k: number): Promise<readonly PrereqState[]>;
  // moments by (thread, created_at desc).
  recentMoments(threadId: string, k: number): Promise<readonly MomentRow[]>;
  // Point reads by primary key (at most MAX_BATCH ids).
  mastery(learnerId: string, knIds: readonly KnId[]): Promise<readonly MasteryRow[]>;
}

export const MAX_BATCH = 100;
