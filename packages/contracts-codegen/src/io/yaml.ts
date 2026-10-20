import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

/** Parses one YAML file; the result is untrusted until a generator validates its shape. */
export function loadYaml(path: string): unknown {
  return parse(readFileSync(path, "utf8")) as unknown;
}

/** Lists the file names in `dir` ending with `suffix`, sorted for deterministic output. */
export function listFiles(dir: string, suffix: string): string[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith(suffix))
    .sort();
}

/** Loads every `*suffix` YAML file of `dir`, keyed by file name. */
export function loadYamlDir(dir: string, suffix: string): Record<string, unknown> {
  return Object.fromEntries(listFiles(dir, suffix).map((name) => [name, loadYaml(join(dir, name))]));
}
