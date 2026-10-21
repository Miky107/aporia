import { exportConst, omitKeys, pascal, unionType } from "../emit/literal.js";
import { schemaToZod } from "../schema/to-zod.js";
import {
  assertCatalogConsistent,
  loadCatalog,
  loadPrimitives,
  primitiveIdSchema,
  propsAsSchema,
  type CatalogDef,
  type PrimitiveDef,
} from "../schema/primitives.js";
import { ContractError } from "../schema/types.js";
import type { Generator } from "./types.js";

const NO_REFS = {
  resolveRef: (ref: string): never => {
    throw new ContractError(`Primitive props may not use $ref (${ref})`);
  },
};

function metaOf(def: PrimitiveDef): Record<string, unknown> {
  return {
    ...omitKeys(def as unknown as Record<string, unknown>, ["examples"]),
    frames: def.frame.split("|").sort(),
    example: def.examples[0] ?? null,
  };
}

function renderTypes(defs: readonly PrimitiveDef[], catalog: CatalogDef): string {
  const tagNames = Object.keys(catalog.tags);
  const interactionNames = Object.keys(catalog.interactionTags);
  const of = (pick: (d: PrimitiveDef) => string): string => unionType(defs.map(pick));
  return `export type PrimitiveType = ${of((d) => d.type)};
export type PrimitiveFamily = ${of((d) => d.family)};
export type PrimitiveStatus = ${of((d) => d.status)};
export type PrimitiveRenderer = ${of((d) => d.renderer)};
export type PrimitiveTag = ${unionType(tagNames)};
export type InteractionKind = ${unionType(interactionNames)};

export interface PrimitiveMeta {
  readonly type: PrimitiveType;
  readonly version: number;
  readonly status: PrimitiveStatus;
  readonly family: PrimitiveFamily;
  readonly description: string;
  readonly renderer: PrimitiveRenderer;
  /** Raw \`frame\` value from the contract, e.g. "axes|number-line" or "self". */
  readonly frame: string;
  /** \`frame\` split on "|": the frames this primitive can sit in. */
  readonly frames: readonly string[];
  /** JSON Schema of each prop, as written in the contract. */
  readonly props: Readonly<Record<string, JsonSchemaNode>>;
  readonly bindable: readonly string[];
  readonly derived: Readonly<Record<string, string>>;
  readonly a11y: { readonly describe: string; readonly verifiedWith: readonly string[] };
  readonly degradesTo: PrimitiveType | null;
  readonly structuralChecks?: readonly string[];
  /** Vocabulary tags; the compose.scene excerpt keeps the primitives whose tags meet the interaction's tags. */
  readonly tags: readonly PrimitiveTag[];
  /** Props that show learner-visible factual text; R-11 grounding scans them for dates, quotes and figures. */
  readonly factual: readonly string[];
  /** The contract's first example, shown to the composer where the placeholder would hide nested fields. */
  readonly example: Readonly<Record<string, unknown>> | null;
}

export interface CatalogRules {
  readonly version: number;
  readonly families: Readonly<Record<PrimitiveFamily, readonly PrimitiveType[]>>;
  readonly rules: {
    readonly maxPrimitives: number;
    readonly maxControls: number;
    readonly maxReadouts: number;
    readonly maxTones: number;
    readonly maxPredictionOverlays: number;
    readonly oneFrameUnlessSelfFramed: boolean;
    readonly everyMarkNeedsFrame: boolean;
  };
  readonly tones: Readonly<Record<string, string>>;
  readonly fonts: Readonly<Record<string, string>>;
  readonly tags: Readonly<Record<PrimitiveTag, string>>;
  readonly interactionTags: Readonly<Record<InteractionKind, readonly PrimitiveTag[]>>;
  readonly representationTags: Readonly<Record<string, readonly PrimitiveTag[]>>;
}
`;
}

function renderPropsSchema(def: PrimitiveDef, idCode: string): string {
  const name = pascal(def.type);
  return `export const ${name}PropsSchema = ${schemaToZod(propsAsSchema(def), NO_REFS)};
export type ${name}Props = z.infer<typeof ${name}PropsSchema>;
export const ${name}PrimitiveSchema = ${name}PropsSchema.extend({ type: z.literal(${JSON.stringify(def.type)}), id: ${idCode} });
export type ${name}Primitive = z.infer<typeof ${name}PrimitiveSchema>;
`;
}

function renderRegistries(defs: readonly PrimitiveDef[]): string {
  const rows = (suffix: string): string =>
    defs.map((d) => `  ${JSON.stringify(d.type)}: ${pascal(d.type)}${suffix},`).join("\n");
  return `/** Props schema per primitive type (without \`type\`/\`id\`). */
export const PRIMITIVE_PROPS_SCHEMAS = {
${rows("PropsSchema")}
} as const;

/** Full instance schema (type + id + props) per primitive type. */
export const PRIMITIVE_SCHEMAS = {
${rows("PrimitiveSchema")}
} as const;

/** Any primitive instance, discriminated by \`type\`. */
export const AnyPrimitiveSchema = z.discriminatedUnion("type", [
${defs.map((d) => `  ${pascal(d.type)}PrimitiveSchema,`).join("\n")}
]);
export type AnyPrimitive = z.infer<typeof AnyPrimitiveSchema>;
`;
}

function catalogValue(catalog: CatalogDef): unknown {
  const {
    version,
    families,
    rules,
    tones,
    fonts,
    tags,
    interactionTags,
    representationTags = {},
  } = catalog;
  return { version, families, rules, tones, fonts, tags, interactionTags, representationTags };
}

/** The excerpt filter lives here so every consumer (runtime, evals, prompt assembly) applies the same rule. */
const EXCERPT_FILTER = `/**
 * Primitives whose tags meet the interaction kind's tags (compose.scene catalog excerpt, R-11).
 * Pure and deterministic: full schemas are shown only for these; the rest appear as cards.
 */
export function primitivesForInteraction(kind: InteractionKind): readonly PrimitiveType[] {
  const wanted = new Set<PrimitiveTag>(CATALOG_RULES.interactionTags[kind]);
  return (Object.values(PRIMITIVES) as readonly PrimitiveMeta[])
    .filter((meta) => meta.tags.some((tag) => wanted.has(tag)))
    .map((meta) => meta.type);
}

/**
 * Primitives that suit the planner's representation (e.g. a device is drawn as a structure, not a chart).
 * A representation the catalog does not list keeps every primitive.
 */
export function primitivesForRepresentation(representation: string): readonly PrimitiveType[] {
  const tags = CATALOG_RULES.representationTags[representation];
  const all = Object.values(PRIMITIVES) as readonly PrimitiveMeta[];
  if (tags === undefined) return all.map((meta) => meta.type);
  const wanted = new Set<PrimitiveTag>(tags);
  return all.filter((meta) => meta.tags.some((tag) => wanted.has(tag))).map((meta) => meta.type);
}
`;

export const primitivesGenerator: Generator = {
  file: "primitives.ts",
  generate: (ctx) => {
    const defs = loadPrimitives(ctx);
    const catalog = loadCatalog(ctx);
    assertCatalogConsistent(catalog, defs);
    const idCode = schemaToZod(primitiveIdSchema(ctx), NO_REFS);
    const meta = Object.fromEntries(defs.map((d) => [d.type, metaOf(d)]));
    return [
      'import { z } from "zod";',
      'import type { JsonSchemaNode } from "./common.js";\n',
      renderTypes(defs, catalog),
      exportConst("PRIMITIVES", "Readonly<Record<PrimitiveType, PrimitiveMeta>>", meta),
      exportConst("CATALOG_RULES", "CatalogRules", catalogValue(catalog)),
      EXCERPT_FILTER,
      ...defs.map((d) => renderPropsSchema(d, idCode)),
      renderRegistries(defs),
    ].join("\n");
  },
};
