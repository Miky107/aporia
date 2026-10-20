import type { ZodType } from "zod";
import { omitKeys } from "../emit/literal.js";
import { loadDomainSchemas } from "../schema/domain.js";
import { loadPrimitives } from "../schema/primitives.js";
import type { GeneratorContext } from "../generators/types.js";

/** The registries exported by the generated `schemas.ts` and `primitives.ts`. */
export interface GeneratedRegistries {
  readonly SCHEMAS: Readonly<Record<string, ZodType>>;
  readonly PRIMITIVE_PROPS_SCHEMAS: Readonly<Record<string, ZodType>>;
}

function issuesOf(schema: ZodType, value: unknown): readonly string[] {
  const result = schema.safeParse(value);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
}

function validateAll(label: string, schema: ZodType | undefined, examples: readonly unknown[]): readonly string[] {
  if (schema === undefined) return [`${label}: no generated schema found`];
  return examples.flatMap((example, i) => issuesOf(schema, example).map((issue) => `${label} examples[${String(i)}] ${issue}`));
}

function withoutIdentity(example: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return omitKeys(example, ["type", "id"]);
}

/** Validates every schema example and every primitive example; returns human-readable problems. */
export function validateExamples(ctx: GeneratorContext, generated: GeneratedRegistries): readonly string[] {
  const fromSchemas = loadDomainSchemas(ctx).flatMap((entry) =>
    validateAll(`schemas/${entry.file}`, generated.SCHEMAS[entry.title], entry.examples),
  );
  const fromPrimitives = loadPrimitives(ctx).flatMap((def) => {
    const examples = def.examples.map(withoutIdentity);
    const wrongType = def.examples.filter((e) => e["type"] !== def.type).map(() => `primitives/${def.type}: example has a different "type"`);
    return [...wrongType, ...validateAll(`primitives/${def.type}`, generated.PRIMITIVE_PROPS_SCHEMAS[def.type], examples)];
  });
  return [...fromSchemas, ...fromPrimitives];
}

/** Schemas that carry no `examples:` (the README asks for at least one); reported as warnings, not failures. */
export function missingExamples(ctx: GeneratorContext): readonly string[] {
  return loadDomainSchemas(ctx)
    .filter((entry) => entry.examples.length === 0)
    .map((entry) => `schemas/${entry.file}: no examples (README requires at least one)`);
}
