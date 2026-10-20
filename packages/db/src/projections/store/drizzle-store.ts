import { sql } from "drizzle-orm";
import type { FieldCipher } from "../../crypto/field-cipher";
import type { AporiaTx } from "../../repositories/_shared/scope";
import { projectionCursor } from "../../schema/graph/cursor";
import { PROJECTOR_NAME, PROJECTOR_VERSION, type ProjectionStore } from "../types";
import { applyDeltas } from "./delta-sink";
import { loadContext } from "./state-loader";

// Store bound to the caller's transaction, so projection and event append commit atomically.
export function createDrizzleProjectionStore(tx: AporiaTx, cipher: FieldCipher): ProjectionStore {
  return {
    load: (event, plan) => loadContext(tx, event, plan),
    apply: (_learnerId, deltas) => applyDeltas(tx, cipher, deltas),
    advanceCursor: async (learnerId, eventId) => {
      await tx
        .insert(projectionCursor)
        .values({ learnerId, projector: PROJECTOR_NAME, version: PROJECTOR_VERSION, lastEventId: eventId })
        .onConflictDoUpdate({
          target: [projectionCursor.learnerId, projectionCursor.projector],
          set: { version: PROJECTOR_VERSION, lastEventId: eventId, updatedAt: sql`now()` },
        });
    },
  };
}
