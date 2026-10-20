import { arrayCode, numberCode, stringCode } from "./constraints.js";
import { mergeObjectSchemas } from "./merge.js";
import { ContractError, type SchemaNode } from "./types.js";

/** What a `$ref` points to: a schema to inline, optionally already exported under `name`. */
export interface RefTarget {
  readonly name?: string;
  readonly schema: SchemaNode;
}

export interface ZodContext {
  readonly resolveRef: (ref: string) => RefTarget;
}

const MAX_DEPTH = 32;

type Builder = (node: SchemaNode, ctx: ZodContext, depth: number) => string;

const TYPE_BUILDERS: Readonly<Record<string, Builder>> = {
  string: (node) => stringCode(node),
  number: (node) => numberCode(node, false),
  integer: (node) => numberCode(node, true),
  boolean: () => "z.boolean()",
  null: () => "z.null()",
  array: (node, ctx, depth) => arrayCode(node, node.items ? convert(node.items, ctx, depth + 1) : "z.unknown()"),
  object: (node, ctx, depth) => objectCode(node, ctx, depth),
};

function typesOf(node: SchemaNode): readonly string[] {
  if (node.type === undefined) return node.properties !== undefined ? ["object"] : [];
  return typeof node.type === "string" ? [node.type] : node.type;
}

function literalCode(value: unknown): string {
  return `z.literal(${JSON.stringify(value)})`;
}

function enumCode(values: readonly unknown[]): string {
  return values.every((v) => typeof v === "string")
    ? `z.enum(${JSON.stringify(values)})`
    : `z.union([${values.map(literalCode).join(", ")}])`;
}

function propertyCode(key: string, node: SchemaNode, required: boolean, render: (n: SchemaNode) => string): string {
  const code = render(node);
  return `  ${JSON.stringify(key)}: ${required ? code : `${code}.optional()`},`;
}

function objectBody(node: SchemaNode, ctx: ZodContext, depth: number): string {
  const required = new Set(node.required ?? []);
  const keys = [...new Set([...Object.keys(node.properties ?? {}), ...required])].sort();
  const lines = keys.map((key) => propertyCode(key, node.properties?.[key] ?? {}, required.has(key), (n) => convert(n, ctx, depth + 1)));
  return `{\n${lines.join("\n")}\n}`;
}

function objectCode(node: SchemaNode, ctx: ZodContext, depth: number): string {
  const ap = node.additionalProperties;
  const hasKeys = Object.keys(node.properties ?? {}).length + (node.required?.length ?? 0) > 0;
  if (!hasKeys) {
    const value = typeof ap === "object" ? convert(ap, ctx, depth + 1) : "z.unknown()";
    return `z.record(z.string(), ${value})`;
  }
  const body = objectBody(node, ctx, depth);
  if (ap === false) return `z.strictObject(${body})`;
  if (ap === true) return `z.looseObject(${body})`;
  const base = `z.object(${body})`;
  return typeof ap === "object" ? `${base}.catchall(${convert(ap, ctx, depth + 1)})` : base;
}

function typedCode(node: SchemaNode, ctx: ZodContext, depth: number): string {
  const types = typesOf(node);
  const nonNull = types.filter((t) => t !== "null");
  const parts = nonNull.map((type) => {
    const build = TYPE_BUILDERS[type];
    if (build === undefined) throw new ContractError(`Unsupported JSON Schema type "${type}"`);
    return build(node, ctx, depth);
  });
  if (parts.length === 0) return types.length === 0 ? "z.unknown()" : "z.null()";
  const core = parts.length === 1 ? (parts[0] ?? "") : `z.union([${parts.join(", ")}])`;
  return nonNull.length < types.length ? `${core}.nullable()` : core;
}

function allOfCode(parts: readonly SchemaNode[], ctx: ZodContext, depth: number): string {
  const resolved = parts.map((part) => (part.$ref === undefined ? part : ctx.resolveRef(part.$ref).schema));
  const merged = mergeObjectSchemas(resolved);
  if (merged !== undefined) return convert(merged, ctx, depth + 1);
  const codes = parts.map((part) => convert(part, ctx, depth + 1));
  return codes.reduce((left, right) => `z.intersection(${left}, ${right})`);
}

/** `oneOf`/`anyOf` become a Zod union (the contracts keep variants disjoint, so first-match equals exactly-one). */
function unionCode(variants: readonly SchemaNode[], ctx: ZodContext, depth: number): string {
  const codes = variants.map((variant) => convert(variant, ctx, depth + 1));
  return codes.length === 1 ? (codes[0] ?? "z.unknown()") : `z.union([${codes.join(", ")}])`;
}

function inlineCode(node: SchemaNode, ctx: ZodContext, depth: number): string {
  if (node.allOf !== undefined) return allOfCode(node.allOf, ctx, depth);
  if (node.oneOf !== undefined) return unionCode(node.oneOf, ctx, depth);
  if (node.anyOf !== undefined) return unionCode(node.anyOf, ctx, depth);
  if (node.const !== undefined) return literalCode(node.const);
  if (node.enum !== undefined) return enumCode(node.enum);
  return typedCode(node, ctx, depth);
}

function refCode(ref: string, ctx: ZodContext, depth: number): string {
  const target = ctx.resolveRef(ref);
  return target.name ?? convert(target.schema, ctx, depth + 1);
}

function convert(node: SchemaNode, ctx: ZodContext, depth: number): string {
  if (depth > MAX_DEPTH) throw new ContractError("JSON Schema nesting too deep (recursive $ref is not supported)");
  const core = node.$ref === undefined ? inlineCode(node, ctx, depth) : refCode(node.$ref, ctx, depth);
  return node.description === undefined ? core : `${core}.describe(${JSON.stringify(node.description)})`;
}

/** Converts a JSON Schema node to the source text of an equivalent Zod v4 expression. */
export function schemaToZod(node: SchemaNode, ctx: ZodContext): string {
  return convert(node, ctx, 0);
}
