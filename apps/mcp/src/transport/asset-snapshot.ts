import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Retain only ordinary files under the build root, once per HTTP listener. O(total bytes). */
export function snapshotAssets(root: string): ReadonlyMap<string, Buffer> {
  const files = new Map<string, Buffer>();
  const visit = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (entry.isFile()) files.set(path, readFileSync(path));
    }
  };
  if (existsSync(root)) visit(root);
  return files;
}
