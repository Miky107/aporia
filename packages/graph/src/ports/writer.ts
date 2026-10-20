import type { GraphDelta } from "../delta.js";

// Write side of the graph. Idempotent by construction: ids are deterministic, so applying the same
// deltas twice leaves the same rows. Bound to the caller's transaction by the adapter.
export interface GraphWriter {
  apply(learnerId: string, deltas: readonly GraphDelta[]): Promise<void>;
}
