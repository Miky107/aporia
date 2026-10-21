import { readFile } from "node:fs/promises";
import { parse } from "yaml";
import { listYamlFilesRecursive } from "../contracts/yaml-io";
import { groupByTask } from "./group";
import { EvalCaseSchema, type EvalCase } from "./schema";

/** Golden sessions and suites have their own formats and are read by the L2 runner and the suite loader; simulator goals are read by the simulate command. */
const SKIPPED_DIRECTORIES = new Set(["sessions", "suites", "simulator"]);

/** Documentation files that live next to cases but are not cases. */
const SKIPPED_FILES = new Set(["suite.schema.yaml"]);

/** Parses one case document; the source is used only in error messages. */
export function parseCase(text: string, source: string): EvalCase {
  const raw: unknown = parse(text);
  const result = EvalCaseSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map(
      (issue) => `${issue.path.map(String).join(".")} ${issue.message}`,
    );
    throw new Error(`Invalid eval case ${source}: ${issues.join("; ")}`);
  }
  return result.data;
}

/** A case file and what parsing it produced: a case, or the reason it is invalid. */
export type CaseFile =
  | { readonly file: string; readonly ok: true; readonly evalCase: EvalCase }
  | { readonly file: string; readonly ok: false; readonly error: string };

/** Reads every case file under `evalsDir`, keeping per-file errors instead of throwing (L0 reports them). */
export async function readCaseFiles(evalsDir: string): Promise<CaseFile[]> {
  const files = await listYamlFilesRecursive(evalsDir, {
    skipDirectories: SKIPPED_DIRECTORIES,
    skipFiles: SKIPPED_FILES,
  });
  return Promise.all(
    files.map(async (file): Promise<CaseFile> => {
      try {
        return { file, ok: true, evalCase: parseCase(await readFile(file, "utf8"), file) };
      } catch (error) {
        return { file, ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    }),
  );
}

/** Loads every case under `evalsDir` (recursively, skipping sessions and suites), validated and unique by id. A missing folder yields no cases. */
export async function loadCases(evalsDir: string): Promise<EvalCase[]> {
  const files = await listYamlFilesRecursive(evalsDir, {
    skipDirectories: SKIPPED_DIRECTORIES,
    skipFiles: SKIPPED_FILES,
  });
  const cases = await Promise.all(
    files.map(async (file) => parseCase(await readFile(file, "utf8"), file)),
  );
  groupByTask(cases);
  return cases;
}
