import Ajv2020 from "ajv/dist/2020.js";
import type { ErrorObject, SchemaObject, ValidateFunction } from "ajv";

/**
 * `strict` rejects unknown keywords and ambiguous types (JSON Schema validation).
 * `lenient` ignores them; used for contract shorthand that is not pure JSON Schema.
 */
export type SchemaMode = "strict" | "lenient";

/** Base URI that relative `$ref: ./<name>.schema.yaml` of a contract schema resolves against. */
const SCHEMA_BASE = "https://aporia.dev/schemas/";

/** Other contract schemas by base name (`claim` for claim.schema.yaml), registered so relative refs resolve. */
export type SiblingSchemas = Readonly<Record<string, object>>;

const caches: Readonly<Record<SchemaMode, WeakMap<object, ValidateFunction>>> = {
  strict: new WeakMap(),
  lenient: new WeakMap(),
};

/**
 * Compiles a JSON Schema (2020-12) once per schema object and mode. Each compile gets its
 * own Ajv instance so that repeated `$id` values across contract files never collide.
 */
export function compileSchema(schema: object, mode: SchemaMode = "strict", siblings: SiblingSchemas = {}): ValidateFunction {
  const cache = caches[mode];
  const cached = cache.get(schema);
  if (cached !== undefined) {
    return cached;
  }
  const ajv = new Ajv2020({ allErrors: true, strict: mode === "strict", allowUnionTypes: true });
  Object.entries(siblings).forEach(([name, sibling]) => ajv.addSchema({ ...sibling, $id: `${SCHEMA_BASE}${name}.schema.yaml` }));
  const validate = ajv.compile(schema as SchemaObject);
  cache.set(schema, validate);
  return validate;
}

/** Returns human-readable validation errors; an empty array means the data is valid. */
export function schemaErrors(schema: object, data: unknown, mode: SchemaMode = "strict", siblings: SiblingSchemas = {}): string[] {
  const validate = compileSchema(schema, mode, siblings);
  return validate(data) ? [] : describeErrors(validate.errors);
}

function describeErrors(errors: readonly ErrorObject[] | null | undefined): string[] {
  return (errors ?? []).map((error) => `${error.instancePath || "/"} ${error.message ?? "is invalid"}`);
}
