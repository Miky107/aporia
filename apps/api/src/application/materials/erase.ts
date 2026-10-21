import type { BlobStore } from "../../ports/blob-store.js";
import type { MaterialsStore } from "../../ports/materials-store.js";

export interface EraseResult {
  /** Blob objects removed from storage. */
  readonly deleted: number;
  /** Blob objects that could not be removed. Their rows are already gone; the objects need a sweep. */
  readonly failed: number;
}

export type EraseOwnerMaterials = (ownerId: string) => Promise<EraseResult>;

export interface EraseMaterialsDeps {
  readonly store: Pick<MaterialsStore, "eraseOwner">;
  readonly blobs: Pick<BlobStore, "delete">;
}

/**
 * Erasure of every material of one owner (ADR-025). The rows go first, in one store call; each blob is then deleted on
 * its own. A failed delete is counted and never thrown, so one bad object cannot stop the rest of the erasure.
 */
export function eraseOwnerMaterials(deps: EraseMaterialsDeps): EraseOwnerMaterials {
  return async (ownerId) => {
    const keys = await deps.store.eraseOwner(ownerId);
    let deleted = 0;
    let failed = 0;
    for (const key of keys) {
      try {
        await deps.blobs.delete(key);
        deleted += 1;
      } catch {
        failed += 1;
      }
    }
    return { deleted, failed };
  };
}
