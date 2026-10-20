import type { EvidenceOutcome, KnId, MasteryRow } from "./mastery/types.js";

// Row-level effects of one event on the learner's graph. Structurally a subset of packages/db's Delta,
// so any db projection store accepts them without mapping.
export interface AddNode {
  readonly op: "AddNode";
  readonly id: string;
  readonly learnerId: string;
  readonly threadId: string | null;
  readonly nodeKind: string;
  readonly title: string;
  readonly body: Record<string, unknown>;
  readonly origin: string;
  readonly confidence: number | null;
  readonly sourceEventId: string;
  readonly aiInvocationId: string | null;
  readonly tValid: Date;
}

export interface AddEdge {
  readonly op: "AddEdge";
  readonly id: string;
  readonly learnerId: string;
  readonly edgeKind: string;
  readonly fromId: string;
  readonly toId: string | null;
  readonly toKnId: string | null;
  readonly weight: number | null;
  readonly polarity: string | null;
  readonly confidence: number | null;
  readonly origin: string;
  readonly sourceEventId: string;
  readonly aiInvocationId: string | null;
  readonly tValid: Date;
}

export interface Invalidate {
  readonly op: "Invalidate";
  readonly learnerId: string;
  readonly target: "node" | "edge";
  readonly id: string;
  readonly at: Date;
}

export interface UpsertMastery {
  readonly op: "UpsertMastery";
  readonly learnerId: string;
  readonly eventId: string;
  readonly at: Date;
  readonly row: MasteryRow;
}

export interface UpsertFrontier {
  readonly op: "UpsertFrontier";
  readonly learnerId: string;
  readonly contractId: string;
  readonly knId: KnId;
  readonly score: number;
  readonly stretch: boolean;
  readonly reason: Record<string, unknown>;
}

export interface DropFrontier {
  readonly op: "DropFrontier";
  readonly learnerId: string;
  readonly contractId: string;
  readonly knId: KnId;
}

export interface AddEvidence {
  readonly op: "AddEvidence";
  readonly learnerId: string;
  readonly eventId: string;
  readonly knIds: readonly KnId[];
  readonly threadId: string | null;
  readonly sessionId: string;
  readonly momentId: string | null;
  readonly itemHash: string | null;
  readonly kind: string;
  readonly outcome: EvidenceOutcome;
  readonly weight: number;
  readonly confidence: number;
  readonly helpLevel: number;
  readonly createdAt: Date;
}

export type GraphDelta = AddNode | AddEdge | Invalidate | UpsertMastery | UpsertFrontier | DropFrontier | AddEvidence;
