import type { LearningMetrics } from "@aporia/graph";
import type { MasteryState } from "../../projections/types";

export interface Mastery {
  readonly knId: string;
  readonly alpha: number;
  readonly beta: number;
  readonly estimate: number;
  readonly uncertainty: number;
  readonly state: MasteryState;
  readonly counts: Record<string, number>;
  readonly lastReviewAt: Date | null;
  readonly nextReviewAt: Date | null;
  readonly intervalDays: number | null;
  readonly updatedAt: Date;
}

export interface FrontierEntry {
  readonly knId: string;
  readonly score: number;
  readonly stretch: boolean;
  readonly reason: Record<string, unknown>;
}

export interface MasteryRepository {
  get(learnerId: string, knId: string): Promise<Mastery | null>;
  // At most LIMITS.listPage ids per call.
  listByKns(learnerId: string, knIds: readonly string[]): Promise<Mastery[]>;
  // Concepts whose next_review_at has passed, most overdue first (index graph_mastery_learner_next_review_idx).
  reviewQueue(learnerId: string, now: Date, limit: number): Promise<Mastery[]>;
  // Best ZPD candidates of a contract (index graph_frontier_learner_contract_score_idx).
  frontier(learnerId: string, contractId: string, limit: number): Promise<FrontierEntry[]>;
  // Knowledge node id of a learner's concept key, created on first use; evidence names it in knIds.
  ensureConcept(learnerId: string, conceptKey: string, title: string): Promise<string>;
  // retention_7d, retention_30d and transfer_ratio (contracts/metrics.yaml), read from assessment_evidence.
  learningMetrics(learnerId: string): Promise<LearningMetrics>;
}
