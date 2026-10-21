import type { MaterialRecord, MaterialsStore } from "../../ports/materials-store.js";
import type { MaterialHit, MaterialsReader, MaterialView } from "../../ports/materials.js";
import { MATERIAL_LIST_MAX } from "./limits.js";
import type { MaterialsSearch } from "./search.js";
import { toMaterialView } from "./view.js";

export interface MaterialsReaderDeps {
  readonly store: Pick<MaterialsStore, "get" | "list">;
  readonly search: MaterialsSearch;
}

/** Owner-scoped read model for the tutor and the notebook. Every answer is a public view, never a stored record. */
export function createMaterialsReader(deps: MaterialsReaderDeps): MaterialsReader {
  return {
    async get(ownerId: string, materialId: string): Promise<MaterialView | undefined> {
      const record = await deps.store.get(ownerId, materialId);
      return record === undefined ? undefined : toMaterialView(record);
    },
    async list(ownerId: string, limit: number): Promise<readonly MaterialView[]> {
      const records: readonly MaterialRecord[] = await deps.store.list(
        ownerId,
        Math.min(limit, MATERIAL_LIST_MAX),
      );
      return records.map((record) => toMaterialView(record));
    },
    search(ownerId: string, query: string, limit: number): Promise<readonly MaterialHit[]> {
      return deps.search(ownerId, query, limit);
    },
  };
}
