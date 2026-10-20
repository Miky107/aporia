import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { parse } from "yaml";
import { listYamlFiles } from "../../contracts/yaml-io";
import type { SiblingSchemas } from "../../validation/json-schema";

const SCHEMA_SUFFIX = ".schema.yaml";

/** Reads every top-level contract schema by base name (`claim` for claim.schema.yaml) so relative `$ref`s resolve. */
export async function readSiblingSchemas(schemasDir: string): Promise<SiblingSchemas> {
  const files = (await listYamlFiles(schemasDir)).filter((file) => file.endsWith(SCHEMA_SUFFIX));
  const entries = await Promise.all(
    files.map(async (file) => [basename(file, SCHEMA_SUFFIX), parse(await readFile(file, "utf8")) as object] as const),
  );
  return Object.fromEntries(entries.filter(([name]) => name !== "scene-spec"));
}
