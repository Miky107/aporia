import type { SlowLayerStore } from "../../ports/slow-layers.js";
import type { MemoryTables } from "./tables.js";

/** Layers are kept by sandbox ref; the owner comes from the session, and a foreign ref reads as a missing one. */
export function createMemorySlowLayerStore(tables: MemoryTables): SlowLayerStore {
  return {
    save: (layer) => {
      const ownerId = tables.sessions.get(layer.sessionId)?.ownerId;
      if (ownerId === undefined)
        return Promise.reject(new Error("slow layer of an unknown session"));
      tables.slowLayers.set(layer.sandboxRef, { layer: { ...layer, ownerId }, gapReported: false });
      return Promise.resolve();
    },
    get: (ownerId, sandboxRef) => {
      const row = tables.slowLayers.get(sandboxRef);
      return Promise.resolve(row?.layer.ownerId === ownerId ? row.layer : null);
    },
    markGap: (ownerId, sandboxRef) => {
      const row = tables.slowLayers.get(sandboxRef);
      if (row?.layer.ownerId !== ownerId || row.gapReported) return Promise.resolve(false);
      tables.slowLayers.set(sandboxRef, { ...row, gapReported: true });
      return Promise.resolve(true);
    },
  };
}
