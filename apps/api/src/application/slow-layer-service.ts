import type { SessionEventStore } from "../ports/session-events.js";
import type { SlowLayer, SlowLayerStore } from "../ports/slow-layers.js";
import { notFound } from "../domain/errors.js";
import type { SessionService } from "./session-service.js";

/** What the gap report prefixes to the learner's reason, so the catalog tells it apart from the composer's gaps. */
export const SLOW_GAP_PREFIX = "slow layer: ";

/** Slow layers read by the sandboxed frame, and the one gap report the frame may raise per layer (ADR-029). */
export interface SlowLayerService {
  /** The owner's layer; another learner's ref and an unknown one both throw not found. */
  get(ownerId: string, sandboxRef: string): Promise<SlowLayer>;
  /** Appends `catalog.gap` to the layer's session the first time; later reports of the same layer do nothing. */
  reportGap(ownerId: string, sandboxRef: string, reason: string): Promise<void>;
}

export interface SlowLayerServiceDeps {
  readonly layers: SlowLayerStore;
  readonly events: SessionEventStore;
  readonly sessions: Pick<SessionService, "requireOwned">;
}

export function createSlowLayerService(deps: SlowLayerServiceDeps): SlowLayerService {
  const get = async (ownerId: string, sandboxRef: string): Promise<SlowLayer> => {
    const layer = await deps.layers.get(ownerId, sandboxRef);
    if (layer === null) throw notFound("sandbox");
    return layer;
  };
  return {
    get,
    reportGap: async (ownerId, sandboxRef, reason) => {
      const layer = await get(ownerId, sandboxRef);
      // Reading the session first also tells the db event store whose session it is.
      await deps.sessions.requireOwned(ownerId, layer.sessionId);
      if (!(await deps.layers.markGap(ownerId, sandboxRef))) return;
      await deps.events.append(layer.sessionId, {
        event: "catalog.gap",
        data: { concept: layer.concept, wanted: SLOW_GAP_PREFIX + reason, turnId: layer.turnId },
      });
    },
  };
}
