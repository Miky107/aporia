import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { FileMap } from "../io/files.js";
import { writeFiles } from "../io/files.js";

const SCRATCH = join(dirname(fileURLToPath(import.meta.url)), "..", "..", ".tmp");

export interface Materialized {
  readonly dir: string;
  readonly load: (file: string) => Promise<Record<string, unknown>>;
  readonly dispose: () => void;
}

/** Writes generated files inside the package (so `zod` resolves) and lets tests import them. */
export function materialize(files: FileMap): Materialized {
  mkdirSync(SCRATCH, { recursive: true });
  const dir = mkdtempSync(join(SCRATCH, "test-"));
  writeFiles(dir, files);
  return {
    dir,
    load: async (file) => (await import(pathToFileURL(join(dir, file)).href)) as Record<string, unknown>,
    dispose: () => {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
