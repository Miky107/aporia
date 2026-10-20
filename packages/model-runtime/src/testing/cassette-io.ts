import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { CassetteIO } from "./cassette-fetch.js";

/** One NDJSON file per request under `dir`. */
export function fileCassetteIO(dir: string): CassetteIO {
  const file = (key: string): string => join(dir, `${key}.ndjson`);
  return {
    read: async (key) => {
      try {
        return await readFile(file(key), "utf8");
      } catch {
        return undefined;
      }
    },
    write: async (key, content) => {
      await mkdir(dir, { recursive: true });
      await writeFile(file(key), content, "utf8");
    },
  };
}

export function memoryCassetteIO(): CassetteIO & { readonly files: ReadonlyMap<string, string> } {
  const files = new Map<string, string>();
  return {
    files,
    read: (key) => Promise.resolve(files.get(key)),
    write: (key, content) => {
      files.set(key, content);
      return Promise.resolve();
    },
  };
}
