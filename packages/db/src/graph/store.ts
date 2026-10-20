import { sql } from "drizzle-orm";
import type { ProjectionState, ProjectionStore } from "@aporia/graph";
import { loadContext } from "../projections/store/state-loader";
import type { AporiaTx } from "../repositories/_shared/scope";
import { projectionCursor } from "../schema/graph/cursor";
import { openHoldsOn } from "./holds";

export const GRAPH_PROJECTOR = "graph";
export const GRAPH_PROJECTOR_VERSION = 1;

// Loads only the touched concepts, their direct dependents and open holds, reusing the db state loader.
export function createGraphProjectionStore(tx: AporiaTx): ProjectionStore {
  return {
    async load(event, plan): Promise<ProjectionState> {
      const context = await loadContext(tx, event, { ...plan, due: false });
      const openHolds = await openHoldsOn(tx, event.learnerId, plan.knIds);
      return {
        mastery: context.mastery,
        dependents: context.dependents,
        prereqs: context.prereqs,
        contractId: context.contractId,
        scope: context.scope,
        maxUnlocks: context.maxUnlocks,
        threadKns: context.threadKns,
        openHolds,
      };
    },
    async advanceCursor(learnerId, eventId) {
      await tx
        .insert(projectionCursor)
        .values({
          learnerId,
          projector: GRAPH_PROJECTOR,
          version: GRAPH_PROJECTOR_VERSION,
          lastEventId: eventId,
        })
        .onConflictDoUpdate({
          target: [projectionCursor.learnerId, projectionCursor.projector],
          set: { version: GRAPH_PROJECTOR_VERSION, lastEventId: eventId, updatedAt: sql`now()` },
        });
    },
  };
}
