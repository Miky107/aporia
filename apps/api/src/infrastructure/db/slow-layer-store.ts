import type { Repositories } from "@aporia/db";
import type { SlowLayerStore } from "../../ports/slow-layers.js";
import type { Directory } from "./directory.js";

export interface DbSlowLayerStoreDeps {
  readonly repos: Repositories;
  readonly directory: Directory;
}

/** Slow layers in interaction.slow_layers. The tutor saves without a learner id; the directory knows the session's. */
export function createDbSlowLayerStore({ repos, directory }: DbSlowLayerStoreDeps): SlowLayerStore {
  const layers = repos.slowLayers;
  return {
    save: async (layer) => {
      const ownerId = directory.sessionOwner(layer.sessionId);
      await layers.insert(ownerId, {
        sandboxRef: layer.sandboxRef,
        threadId: layer.threadId,
        sessionId: layer.sessionId,
        momentId: layer.momentId,
        turnId: layer.turnId,
        kind: layer.kind,
        code: layer.code,
        concept: layer.concept,
      });
    },
    get: async (ownerId, sandboxRef) => {
      const row = await layers.get(ownerId, sandboxRef);
      if (row === null) return null;
      return {
        ownerId,
        sandboxRef: row.sandboxRef,
        threadId: row.threadId,
        sessionId: row.sessionId,
        momentId: row.momentId,
        turnId: row.turnId,
        kind: row.kind,
        code: row.code,
        concept: row.concept,
      };
    },
    markGap: (ownerId, sandboxRef) => layers.markGap(ownerId, sandboxRef),
  };
}
