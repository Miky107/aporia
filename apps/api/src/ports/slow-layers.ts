import type { SlowLayerRecord, SlowLayerSink } from "@aporia/tutor";

/** One slow layer as the api reads it back: the tutor's record plus its owner and whether a gap was reported. */
export interface SlowLayer extends SlowLayerRecord {
  readonly ownerId: string;
}

/**
 * Slow-layer code by sandbox ref (ADR-029). The tutor saves through `save` (the owner comes from the session); every
 * read is scoped to one owner, so another learner's ref behaves as a missing one.
 */
export interface SlowLayerStore extends SlowLayerSink {
  get(ownerId: string, sandboxRef: string): Promise<SlowLayer | null>;
  /** Marks the layer's one gap report. True only for the call that set it; false when already set or not the owner's. */
  markGap(ownerId: string, sandboxRef: string): Promise<boolean>;
}
