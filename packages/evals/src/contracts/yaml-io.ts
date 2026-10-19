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
