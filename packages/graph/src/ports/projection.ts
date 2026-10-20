import type { GraphDelta } from "../delta.js";
import type { ScopeEntry } from "../frontier/types.js";
import type { KnId, MasteryRow } from "../mastery/types.js";
import type { OpenHold } from "../misconception/types.js";

// The slice of persisted `interaction.events` a projector reads.
export interface ProjectableEvent {
  readonly id: string;
  readonly learnerId: string;
  readonly threadId: string | null;
  readonly sessionId: string;
  readonly ts: Date;
  readonly type: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

// What a projector declares it needs, so the store loads O(touched concepts) rows and nothing else.
export interface LoadPlan {
  readonly knIds: readonly KnId[];
  readonly withDependents: boolean;
}

// Preloaded, read-only view for one event (R-10 section 7 `ProjectionState`).
export interface ProjectionState {
  readonly mastery: ReadonlyMap<KnId, MasteryRow>;
  // knId -> concepts that list it as a direct prerequisite / its direct prerequisites (closure depth 1).
  readonly dependents: ReadonlyMap<KnId, readonly KnId[]>;
  readonly prereqs: ReadonlyMap<KnId, readonly KnId[]>;
  readonly contractId: string | null;
  readonly scope: ReadonlyMap<KnId, ScopeEntry>;
  readonly maxUnlocks: number;
  readonly threadKns: ReadonlySet<KnId>;
  readonly openHolds: readonly OpenHold[];
}

// Pure and synchronous: plan() declares what to preload, apply() maps (event, state) to deltas.
export interface EventProjector {
  readonly type: string;
  plan(event: ProjectableEvent): LoadPlan;
  apply(event: ProjectableEvent, state: ProjectionState): readonly GraphDelta[];
}

// Read side of the projection; bound to the caller's transaction by the adapter.
export interface ProjectionStore {
  load(event: ProjectableEvent, plan: LoadPlan): Promise<ProjectionState>;
  advanceCursor(learnerId: string, eventId: string): Promise<void>;
}
