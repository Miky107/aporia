import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { parse } from "yaml";
import { listYamlFiles } from "../contracts/yaml-io";
import { SuiteSchema, type Suite } from "./schema";

/** Where suites live under the contracts folder. */
export function suitesDir(contractsDir: string): string {
  return join(contractsDir, "evals", "suites");
}

/** A suite file and what parsing it produced: a suite, or the reason it is invalid. */
export type SuiteFile =
  | { readonly file: string; readonly name: string; readonly suite: Suite }
  | { readonly file: string; readonly name: string; readonly error: string };

/** Parses one suite document; the file name (without extension) must equal the suite id. */
export function parseSuite(text: string, file: string): Suite {
  const result = SuiteSchema.safeParse(parse(text));
  if (!result.success) {
    const issues = result.error.issues.map((issue) => `${issue.path.map(String).join(".")} ${issue.message}`);
    throw new Error(`Invalid suite ${file}: ${issues.join("; ")}`);
  }
  const name = stemOf(file);
  if (result.data.id !== name) {
    throw new Error(`Invalid suite ${file}: id "${result.data.id}" must equal the file name "${name}"`);
  }
  return result.data;
}

/** Reads every suite file under contracts/evals/suites, keeping per-file errors instead of throwing. */
export async function readSuiteFiles(contractsDir: string): Promise<SuiteFile[]> {
  const files = await listYamlFiles(suitesDir(contractsDir));
  return Promise.all(files.map(async (file) => readSuiteFile(file)));
}

/** Loads and validates every suite; throws on the first invalid file or duplicate id. */
export async function loadSuites(contractsDir: string): Promise<Suite[]> {
  const loaded = await readSuiteFiles(contractsDir);
  return loaded.map((entry) => {
    if ("error" in entry) {
      throw new Error(entry.error);
    }
    return entry.suite;
  });
}

async function readSuiteFile(file: string): Promise<SuiteFile> {
  const name = stemOf(file);
  try {
    return { file, name, suite: parseSuite(await readFile(file, "utf8"), file) };
  } catch (error) {
    return { file, name, error: error instanceof Error ? error.message : String(error) };
  }
}

function stemOf(file: string): string {
  return basename(file).replace(/\.ya?ml$/, "");
}
