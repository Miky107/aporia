import type { GraphWriter } from "@aporia/graph";
import type { FieldCipher } from "../crypto/field-cipher";
import { applyDeltas } from "../projections/store/delta-sink";
import type { AporiaTx } from "../repositories/_shared/scope";

// Reuses the sink the history projector already writes through (sealing, batching, ON CONFLICT replay safety).
export function createDrizzleGraphWriter(tx: AporiaTx, cipher: FieldCipher): GraphWriter {
  return { apply: (_learnerId, deltas) => applyDeltas(tx, cipher, deltas) };
}
