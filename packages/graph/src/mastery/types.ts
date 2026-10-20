import { MASTERY_STATES } from "@aporia/core/generated";
import type { EvidenceOutcome, MasteryState } from "@aporia/core/generated";

export { MASTERY_STATES };
export type { EvidenceOutcome, MasteryState };
export type KnId = string;

// One learner's posterior on one shared knowledge node (graph.mastery row).
export interface MasteryRow {
  readonly knId: KnId;
  readonly alpha: number;
  readonly beta: number;
  readonly state: MasteryState;
  readonly counts: Readonly<Record<string, number>>;
  readonly lastTransferAt: Date | null;
  readonly lastReviewAt: Date | null;
  readonly nextReviewAt: Date | null;
  readonly intervalDays: number | null;
  readonly helpProfile: Readonly<Record<string, number>> | null;
}

// ADR-008 evidence as it weighs on the posterior.
export interface EvidenceInput {
  readonly outcome: EvidenceOutcome;
  readonly weight: number;
  readonly confidence: number;
  readonly helpLevel: number;
}

export interface EvidenceEvent extends EvidenceInput {
  readonly kind: string;
  readonly at: Date;
}
