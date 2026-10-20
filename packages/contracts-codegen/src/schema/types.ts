/** Subset of JSON Schema 2020-12 the contracts use. Anything else is rejected loudly by the converter. */
export interface SchemaNode {
  readonly $ref?: string;
  readonly type?: string | readonly string[];
  readonly format?: string;
  readonly description?: string;
  readonly enum?: readonly unknown[];
  readonly const?: unknown;
  readonly properties?: Readonly<Record<string, SchemaNode>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean | SchemaNode;
  readonly items?: SchemaNode;
  readonly allOf?: readonly SchemaNode[];
  readonly oneOf?: readonly SchemaNode[];
  readonly anyOf?: readonly SchemaNode[];
  readonly minimum?: number;
  readonly maximum?: number;
  readonly exclusiveMinimum?: number;
  readonly exclusiveMaximum?: number;
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly pattern?: string;
  readonly propertyNames?: SchemaNode;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly $defs?: Readonly<Record<string, SchemaNode>>;
  readonly title?: string;
  readonly examples?: readonly unknown[];
}

export class ContractError extends Error {
  override readonly name = "ContractError";
}

/** Narrows an untrusted YAML value to a plain object. */
export function asRecord(value: unknown, what: string): Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ContractError(`${what}: expected a mapping`);
  }
  return value as Readonly<Record<string, unknown>>;
}

/** Narrows an untrusted YAML value to an array. */
export function asArray(value: unknown, what: string): readonly unknown[] {
  if (!Array.isArray(value)) throw new ContractError(`${what}: expected a list`);
  return value as readonly unknown[];
}

/** Treats a YAML mapping as a schema node (shape is validated lazily by the converter). */
export function asSchema(value: unknown, what: string): SchemaNode {
  return asRecord(value, what);
}

/** Resolves a local JSON pointer such as `#/$defs/line` inside `doc`. */
export function resolvePointer(doc: unknown, ref: string): unknown {
  const segments = ref.replace(/^#\/?/, "").split("/").filter(Boolean);
  return segments.reduce<unknown>((node, segment) => {
    if (typeof node !== "object" || node === null || !(segment in node)) {
      throw new ContractError(`Unresolvable $ref ${ref} (missing "${segment}")`);
    }
    return (node as Record<string, unknown>)[segment];
  }, doc);
}
