import type { Params } from "../model/index.js";
import type { InteractionKind } from "../spec-extensions.js";

/** ADR-008 evidence classes: I = Interpretar, R = Resolver, J = Justificar, T = Transferir. */
export type TestType = "I" | "R" | "J" | "T";

export type EvidenceValue = number | string | readonly (number | string)[];

/** R-11 §4.4 `evidence.event`. */
export interface EvidenceEvent {
  readonly momentId: string;
  readonly interactionId: string;
  readonly kind: InteractionKind;
  readonly value: EvidenceValue;
  readonly atMs: number;
  readonly predictionRef?: string;
  readonly probeValue?: number | string | readonly (number | string)[];
  readonly testType: TestType;
}

/** Everything the runtime needs from its surroundings; the clock is injected for determinism. */
export interface InteractionHost {
  readonly momentId: string;
  now(): number;
  setParams(partial: Params): void;
  emit(e: EvidenceEvent): void;
}

export interface InteractionRuntime {
  /**
   * Normalises `value`, applies `sets`, emits and returns the evidence event. Interactions with an `id` are
   * dispatched by it; the others by their index in the list. Throws InteractionError.
   */
  dispatch(interactionId: string | number, value: unknown): EvidenceEvent;
  /** Dispatch keys in list order: the declared `id`, else the index as a string. */
  readonly ids: readonly string[];
}
