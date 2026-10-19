import { join } from "node:path";
import { z } from "zod";
import { listYamlFiles, readYamlAs } from "../../contracts/yaml-io";

const RecordSchema = z.record(z.string(), z.unknown());

const PrimitiveFileSchema = z.looseObject({
  type: z.string().min(1),
  props: RecordSchema.default({}),
  examples: z.array(RecordSchema).default([]),
});

export interface PrimitiveDef {
  readonly type: string;
  readonly file: string;
  /**
   * Contract props are shorthand maps (`name: { type, enum, ... }`), not full schemas.
   * They are wrapped here into an object schema so that instances can be validated.
   */
  readonly propsSchema: Readonly<Record<string, unknown>>;
  readonly examples: readonly Record<string, unknown>[];
  /** Props definitions with keys that are not JSON Schema keywords (contract findings). */
  readonly propFindings: readonly string[];
}

/** JSON Schema keywords plus the contract's own `description` annotation. */
const KNOWN_PROP_KEYWORDS: ReadonlySet<string> = new Set([
  "type", "description", "enum", "const", "default", "format", "pattern",
  "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum",
  "minLength", "maxLength", "minItems", "maxItems", "uniqueItems",
  "items", "properties", "required", "additionalProperties",
]);

export function toObjectSchema(props: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return { type: "object", properties: props };
}

/** Lists prop keywords that are not recognised, e.g. the stray `j)` key left by an unquoted comma in YAML. */
export function propFindingsOf(
  file: string,
  props: Readonly<Record<string, unknown>>,
): string[] {
  return Object.entries(props).flatMap(([name, definition]) => {
    const keys = definition !== null && typeof definition === "object" ? Object.keys(definition) : [];
    return keys
      .filter((key) => !KNOWN_PROP_KEYWORDS.has(key))
      .map((key) => `${file}: prop ${name} has unknown keyword ${JSON.stringify(key)}`);
  });
}

/** Loads `schemas/primitives/*.yaml`, skipping the `_catalog.yaml` rules file. */
export async function loadPrimitiveCatalog(schemasDir: string): Promise<PrimitiveDef[]> {
  const files = (await listYamlFiles(join(schemasDir, "primitives"))).filter((file) => !file.includes("/_"));
  return Promise.all(files.map(async (file) => {
    const parsed = await readYamlAs(file, PrimitiveFileSchema);
    return {
      type: parsed.type,
      file,
      propsSchema: toObjectSchema(parsed.props),
      examples: parsed.examples,
      propFindings: propFindingsOf(file, parsed.props),
    };
  }));
}
