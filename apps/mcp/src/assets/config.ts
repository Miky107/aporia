import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
/** Explicit local file grants; byte imports need no filesystem grants. */
export function configuredAssetRoots(raw: string | undefined): readonly string[] {
  if (!raw) return [];
  const roots: unknown = JSON.parse(raw);
  if (
    !Array.isArray(roots) ||
    roots.length > 16 ||
    !roots.every((p) => typeof p === "string" && isAbsolute(p))
  )
    throw new Error("APORIA_ASSET_ROOTS must be a JSON array of at most 16 absolute directories");
  return roots.map((p) => pathToFileURL(String(p)).href);
}
