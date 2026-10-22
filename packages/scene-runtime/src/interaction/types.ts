import type { Params } from "../model/index.js";
import type { InteractionKind } from "../spec-extensions.js";

/** A normalised interaction value: a number, a string, or a flat list of them. */
export type InteractionValue = number | string | readonly (number | string)[];

/** What one dispatch did: which interaction, its kind and the normalised value. */
export interface InteractionEvent {
  readonly interactionId: string;
  readonly kind: InteractionKind;
  readonly value: InteractionValue;
  /** The key of the scene's `as: prediction` interaction, when it has one. */
  readonly predictionRef?: string;
  /** The value itself when the interaction is a probe (`as: probe`). */
  readonly probeValue?: InteractionValue;
}

/** Everything the runtime needs from its surroundings. */
export interface InteractionHost {
  setParams(partial: Params): void;
}

export interface InteractionRuntime {
  /**
   * Normalises `value`, applies `sets` and returns the event. Interactions with an `id` are dispatched by it;
   * the others by their index in the list. Throws InteractionError.
   */
  dispatch(interactionId: string | number, value: unknown): InteractionEvent;
  /** Dispatch keys in list order: the declared `id`, else the index as a string. */
  readonly ids: readonly string[];
}
