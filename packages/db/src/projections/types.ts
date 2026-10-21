import type {
  EvidenceOutcome,
  KnId,
  LinkDecision,
  LinkRelation,
  MasteryRow,
  MasteryState,
} from "@aporia/graph";
export { MASTERY_STATES } from "@aporia/graph";
export type { EvidenceOutcome, KnId, MasteryRow, MasteryState };

// Version of the projection logic. Bump it when handler semantics change; rebuild() then replays history.
export const PROJECTOR_NAME = "history";
export const PROJECTOR_VERSION = 1;

export interface ProjectableEvent {
  readonly id: string;
  readonly learnerId: string;
  readonly threadId: string | null;
  readonly sessionId: string;
  readonly ts: Date;
  readonly type: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface ScopeEntry {
  readonly authorOrder: number;
  readonly mandatory: boolean;
  readonly unlocks: number;
}

// Everything a pure handler may read. Loaded in O(touched concepts) by the ProjectionStore.
export interface ProjectionContext {
  readonly event: ProjectableEvent;
  readonly mastery: ReadonlyMap<KnId, MasteryRow>;
  // knId -> concepts that list it as a direct prerequisite / its direct prerequisites.
  readonly dependents: ReadonlyMap<KnId, readonly KnId[]>;
  readonly prereqs: ReadonlyMap<KnId, readonly KnId[]>;
  readonly contractId: string | null;
  readonly scope: ReadonlyMap<KnId, ScopeEntry>;
  readonly maxUnlocks: number;
  // Concepts (among the candidates) that already have evidence in this event's thread.
  readonly threadKns: ReadonlySet<KnId>;
  readonly due: readonly KnId[];
}

export interface LoadPlan {
  readonly knIds: readonly KnId[];
  readonly withDependents: boolean;
  readonly due: boolean;
}

export type Delta =
  | AddNode
  | AddEdge
  | Invalidate
  | UpsertMastery
  | UpsertFrontier
  | DropFrontier
  | AddEvidence
  | OpenPin
  | ClosePin
  | AddLink
  | DecideLink;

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

export interface OpenPin {
  readonly op: "OpenPin";
  readonly learnerId: string;
  readonly threadId: string;
  readonly momentId: string;
  readonly name: string;
  readonly eventId: string;
  readonly at: Date;
}

export interface ClosePin {
  readonly op: "ClosePin";
  readonly learnerId: string;
  readonly momentId: string;
  readonly eventId: string;
  readonly at: Date;
}

// A suggested concept link (link.suggested). `origin` is 'joint' exactly when there is no score.
export interface AddLink {
  readonly op: "AddLink";
  readonly id: string;
  readonly learnerId: string;
  readonly relation: LinkRelation;
  readonly nodeAId: string;
  readonly nodeBId: string;
  readonly mapping: string | null;
  readonly score: number | null;
  readonly origin: "system" | "joint";
  readonly suggestedEventId: string;
  readonly recordedAt: Date;
}

// The person's decision on a suggested link (link.confirmed / link.rejected); applies only to suggested links.
export interface DecideLink {
  readonly op: "DecideLink";
  readonly learnerId: string;
  readonly linkId: string;
  readonly status: LinkDecision;
  readonly eventId: string;
  readonly at: Date;
}

// Handlers are pure and synchronous: plan() declares what to preload, apply() maps context to deltas.
export interface EventHandler {
  readonly type: string;
  plan(event: ProjectableEvent): LoadPlan;
  apply(context: ProjectionContext): readonly Delta[];
}

// Persistence port for the projector; the Drizzle adapter and the in-memory adapter both implement it.
export interface ProjectionStore {
  load(event: ProjectableEvent, plan: LoadPlan): Promise<ProjectionContext>;
  apply(learnerId: string, deltas: readonly Delta[]): Promise<void>;
  advanceCursor(learnerId: string, eventId: string): Promise<void>;
}
