import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { isYamlName } from "../contracts/yaml-io";
import { groupByTask } from "./group";
import { EvalCaseSchema, type EvalCase } from "./schema";

/** Golden sessions have their own format and are read by the L2 runner. */
const SKIPPED_DIRECTORIES = new Set(["sessions"]);

/** Parses one case document; the source is used only in error messages. */
export function parseCase(text: string, source: string): EvalCase {
  const raw: unknown = parse(text);
  const result = EvalCaseSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => `${issue.path.map(String).join(".")} ${issue.message}`);
    throw new Error(`Invalid eval case ${source}: ${issues.join("; ")}`);
  }
  return result.data;
}

/** Loads every case under `evalsDir` (recursively, skipping golden sessions), validated and unique by id. */
export async function loadCases(evalsDir: string): Promise<EvalCase[]> {
  const files = await listCaseFiles(evalsDir);
  const cases = await Promise.all(files.map(async (file) => parseCase(await readFile(file, "utf8"), file)));
  groupByTask(cases);
  return cases;
}

async function listCaseFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        return SKIPPED_DIRECTORIES.has(entry.name) ? [] : listCaseFiles(path);
      }
      return isYamlName(entry.name) ? [path] : [];
    }),
  );
  return nested.flat().sort();
}
