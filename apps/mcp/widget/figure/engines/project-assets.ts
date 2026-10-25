import { assetRefs, assetUri } from "../../../src/assets/references.js";
import type { AssetSource } from "./chunks.js";
/** Referenced resources are loaded once before a figure is ready, including isolated programs. */
export async function loadProjectAssets(
  source: AssetSource,
  spec: unknown,
  project = "",
): Promise<Record<string, string>> {
  const assets: Record<string, string> = {};
  for (const ref of assetRefs(spec)) {
    const data = await source.read?.(assetUri(project, ref));
    if (!data) throw new Error("image resource could not load");
    assets[ref] = data;
  }
  return assets;
}
