import type { Dirent } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import type { z } from "zod";

/** Reads a YAML file and validates it against a Zod schema, failing with the file path in the message. */
export async function readYamlAs<T>(file: string, schema: z.ZodType<T>): Promise<T> {
  const raw: unknown = parse(await readFile(file, "utf8"));
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => `${issue.path.map(String).join(".")} ${issue.message}`);
    throw new Error(`Invalid contract file ${file}: ${issues.join("; ")}`);
  }
  return result.data;
}

/** Lists YAML files directly inside a folder, sorted; a missing folder yields an empty list. */
export async function listYamlFiles(dir: string): Promise<string[]> {
  const names = await readdir(dir).catch((error: unknown) => {
    if (isNotFound(error)) {
      return [];
    }
    throw error;
  });
  return names.filter(isYamlName).sort().map((name) => join(dir, name));
}

export function isYamlName(name: string): boolean {
  return name.endsWith(".yaml") || name.endsWith(".yml");
}

function isNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

export interface WalkOptions {
  /** Directory names that are not descended into. */
  readonly skipDirectories?: ReadonlySet<string>;
  /** File names that are ignored. */
  readonly skipFiles?: ReadonlySet<string>;
}

/** Lists YAML files under a folder recursively, sorted; a missing folder yields an empty list. */
export async function listYamlFilesRecursive(dir: string, options: WalkOptions = {}): Promise<string[]> {
  const files = await walk(dir, options);
  return files.sort();
}

async function walk(dir: string, options: WalkOptions): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch((error: unknown) => {
    if (isNotFound(error)) {
      return [];
    }
    throw error;
  });
  const nested = await Promise.all(entries.map(async (entry) => walkEntry(join(dir, entry.name), entry, options)));
  return nested.flat();
}

async function walkEntry(path: string, entry: Dirent, options: WalkOptions): Promise<string[]> {
  if (entry.isDirectory()) {
    return options.skipDirectories?.has(entry.name) === true ? [] : walk(path, options);
  }
  const skipped = options.skipFiles?.has(entry.name) === true;
  return isYamlName(entry.name) && !skipped ? [path] : [];
}
