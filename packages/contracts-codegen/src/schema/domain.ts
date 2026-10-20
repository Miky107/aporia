import type { GeneratorContext } from "../generators/types.js";
import { pascal } from "../emit/literal.js";
import type { RefTarget } from "./to-zod.js";
import { ContractError, asSchema, resolvePointer, type SchemaNode } from "./types.js";

export interface DomainSchema {
  readonly file: string;
  readonly title: string;
  /** Name of the exported Zod constant, e.g. `MomentSchema`. */
  readonly constName: string;
  readonly schema: SchemaNode;
  readonly examples: readonly unknown[];
}

const SUFFIX = ".schema.yaml";

/** Loads every `schemas/*.schema.yaml`, sorted by file name. */
export function loadDomainSchemas(ctx: GeneratorContext): readonly DomainSchema[] {
  return Object.entries(ctx.loadDir("schemas", SUFFIX)).map(([file, raw]) => {
    const schema = asSchema(raw, file);
    if (schema.title === undefined) throw new ContractError(`${file}: missing title`);
    return { file, title: schema.title, constName: `${pascal(schema.title)}Schema`, schema, examples: schema.examples ?? [] };
  });
}

/** Replaces local `#/...` refs by their targets so a schema can be used outside its own document. */
export function inlineLocalRefs(node: unknown, root: unknown, depth = 0): unknown {
  if (depth > 32) throw new ContractError("Recursive local $ref is not supported");
  if (Array.isArray(node)) return node.map((item) => inlineLocalRefs(item, root, depth + 1));
  if (typeof node !== "object" || node === null) return node;
  const record = node as Record<string, unknown>;
  const ref = record["$ref"];
  if (typeof ref === "string" && ref.startsWith("#")) return inlineLocalRefs(resolvePointer(root, ref), root, depth + 1);
  return Object.fromEntries(Object.entries(record).map(([k, v]) => [k, inlineLocalRefs(v, root, depth + 1)]));
}

/**
 * Builds a `$ref` resolver for one document. Local pointers are inlined; references to other domain
 * schema files (by base name, whatever the relative prefix) become the exported const, recorded in `used`.
 */
export function createResolver(
  doc: unknown,
  domain: readonly DomainSchema[],
  used: Set<string>,
): (ref: string) => RefTarget {
  return (ref) => {
    if (ref.startsWith("#")) return { schema: asSchema(resolvePointer(doc, ref), ref) };
    const file = ref.split("/").pop() ?? ref;
    const target = domain.find((entry) => entry.file === file);
    if (target === undefined) throw new ContractError(`Unresolvable $ref ${ref}`);
    used.add(target.constName);
    return { name: target.constName, schema: asSchema(inlineLocalRefs(target.schema, target.schema), ref) };
  };
}
