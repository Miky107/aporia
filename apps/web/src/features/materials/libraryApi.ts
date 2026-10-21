import {
  deleteMaterial,
  importMaterialGit,
  importMaterialUrl,
  listMaterials,
  searchMaterials,
} from "./api/client";
import type { MaterialAccepted, MaterialGitInput, MaterialHit, MaterialView } from "./api/types";
import { uploadWithProgress } from "./api/uploadWithProgress";
import type { ProgressUploadOptions } from "./api/uploadWithProgress";

/** Everything the library page asks of the API; tests pass a fake. */
export interface LibraryApi {
  readonly list: () => Promise<readonly MaterialView[]>;
  readonly upload: (file: File, options: ProgressUploadOptions) => Promise<MaterialAccepted>;
  readonly importUrl: (url: string) => Promise<MaterialAccepted>;
  readonly importGit: (input: MaterialGitInput) => Promise<MaterialAccepted>;
  readonly remove: (materialId: string) => Promise<void>;
  readonly search: (query: string) => Promise<readonly MaterialHit[]>;
}

export const LIBRARY_API: LibraryApi = {
  list: () => listMaterials(),
  upload: uploadWithProgress,
  importUrl: (url) => importMaterialUrl(url),
  importGit: (input) => importMaterialGit(input),
  remove: (materialId) => deleteMaterial(materialId),
  search: (query) => searchMaterials(query),
};
