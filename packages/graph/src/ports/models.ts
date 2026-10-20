import type { EvidenceOutcome, KnId, MasteryState } from "../mastery/types.js";

export interface FrontierRow {
  readonly knId: KnId;
  readonly title: string;
  readonly state: MasteryState;
  readonly estimate: number;
  readonly score: number;
  readonly stretch: boolean;
  // Explanation stored by the projector: { state, mandatory, unlocks }.
  readonly reason: Readonly<Record<string, unknown>>;
  readonly lastTouchedAt: Date | null;
  readonly intervalDays: number | null;
}

export interface DueRow {
  readonly knId: KnId;
  readonly title: string;
  readonly dueSince: Date;
}

export interface MisconceptionRow {
  readonly misconceptionId: string;
  readonly conceptId: KnId;
  readonly confidence: number;
  readonly repairedBy: readonly string[];
}

export interface EvidenceRow {
  readonly knId: KnId;
  readonly kind: string;
  readonly outcome: EvidenceOutcome;
  readonly at: Date;
}

export interface MomentRow {
  readonly momentId: string;
  readonly figNumber: number;
  readonly title: string;
}

export interface ExcerptInput {
  readonly learnerId: string;
  readonly threadId: string;
  readonly contractId: string | null;
  readonly now: Date;
  // Concept the learner is stuck on (stuckCounter >= 2); drives `stuck` and the prerequisite chain.
  readonly stuckOn?: KnId;
}
