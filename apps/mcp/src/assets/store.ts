import { assetUri, assetHash, assetRefs } from "./references.js";
export { assetUri, assetHash, assetRefs } from "./references.js";
import { createHash } from "node:crypto";
import { join } from "node:path";

import { readJson, writeAtomic } from "../adapters/atomic.js";
import { ToolFailure } from "../tools/context.js";
export const ASSET_LIMITS = { bytes: 4 * 1024 * 1024, count: 512, total: 128 * 1024 * 1024 };
export interface AssetSource {
  readonly title: string;
  readonly url?: string | undefined;
  readonly license?: string | undefined;
  readonly note?: string | undefined;
}
export interface AssetRecord {
  readonly hash: string;
  readonly mimeType: "image/png" | "image/jpeg" | "image/svg+xml";
  readonly bytes: number;
  readonly width: number;
  readonly height: number;
  readonly data: string;
  readonly parts: readonly string[];
  readonly sources: readonly AssetSource[];
  readonly createdAt: string;
}
function path(home: string, project: string, ref: string): string {
  assetUri(project, ref);
  return join(home, "projects", project, "assets", `${assetHash(ref)}.json`);
}
export async function loadAsset(
  home: string,
  project: string,
  ref: string,
): Promise<AssetRecord | undefined> {
  return (await readJson(path(home, project, ref))) as AssetRecord | undefined;
}
/** Called under the project lock. No referenced version's resources are garbage-collected. */
export async function saveAsset(
  home: string,
  project: string,
  input: Omit<AssetRecord, "hash">,
): Promise<AssetRecord> {
  const hash = assetFingerprint(input.data),
    prior = await loadAsset(home, project, hash);
  const sources = [...(prior?.sources ?? []), ...input.sources].filter(
    (source, i, all) => all.findIndex((v) => JSON.stringify(v) === JSON.stringify(source)) === i,
  );
  if (sources.length > 32)
    throw new ToolFailure("asset provenance budget exceeded; reuse the existing reference");
  const record = { ...input, hash, sources, createdAt: prior?.createdAt ?? input.createdAt };
  await writeAtomic(path(home, project, hash), JSON.stringify(record));
  return record;
}
export async function sceneAssets(
  home: string,
  project: string,
  spec: unknown,
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  let totalBytes = 0,
    pixels = 0;
  for (const ref of assetRefs(spec)) {
    const asset = await loadAsset(home, project, ref);
    if (!asset) throw new ToolFailure(`unknown project asset: ${ref}`);
    totalBytes += asset.bytes;
    pixels += asset.width * asset.height;
    if (totalBytes > 16 * 1024 * 1024 || pixels > 16 * 1024 * 1024)
      throw new ToolFailure(
        "figure exceeds visual resource budget; crop or reduce image resolution",
      );
    result[ref] = `data:${asset.mimeType};base64,${asset.data}`;
  }
  return result;
}

export function assetFingerprint(data: string): string {
  return createHash("sha256").update(Buffer.from(data, "base64")).digest("hex");
}
