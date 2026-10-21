import { ContractError, asArray, asRecord, asSchema, type SchemaNode } from "./types.js";
import type { GeneratorContext } from "../generators/types.js";

export interface PrimitiveDef {
  readonly type: string;
  readonly version: number;
  readonly status: string;
  readonly family: string;
  readonly description: string;
  readonly renderer: string;
  readonly frame: string;
  readonly props: Readonly<Record<string, SchemaNode>>;
  readonly bindable: readonly string[];
  readonly derived: Readonly<Record<string, string>>;
  readonly a11y: { readonly describe: string; readonly verifiedWith: readonly string[] };
  readonly degradesTo: string | null;
  readonly structuralChecks?: readonly string[];
  /** Vocabulary tags (declared in `_catalog.yaml`) used to filter the compose.scene catalog excerpt. */
  readonly tags: readonly string[];
  /** Props that display learner-visible factual text (dates, quotes, figures); R-11 grounding scans them. */
  readonly factual: readonly string[];
  readonly examples: readonly Readonly<Record<string, unknown>>[];
}

export interface CatalogDef {
  readonly version: number;
  readonly families: Readonly<Record<string, readonly string[]>>;
  readonly rules: Readonly<Record<string, number | boolean>>;
  readonly tones: Readonly<Record<string, string>>;
  readonly fonts: Readonly<Record<string, string>>;
  /** Closed vocabulary of primitive tags. */
  readonly tags: Readonly<Record<string, string>>;
  /** Interaction kind -> tags a primitive needs (any of) to be part of the catalog excerpt. */
  readonly interactionTags: Readonly<Record<string, readonly string[]>>;
  /** Planner representation -> tags a primitive needs (any of) to stay in the excerpt; unlisted representations do not filter. */
  readonly representationTags?: Readonly<Record<string, readonly string[]>>;
}

const PRIMITIVES_DIR = "schemas/primitives";
const CATALOG_FILE = "_catalog.yaml";
const RESERVED_PROPS = ["type", "id"];

function asStrings(value: unknown, what: string): readonly string[] {
  const list = asArray(value, what);
  if (!list.every((item) => typeof item === "string"))
    throw new ContractError(`${what}: expected a list of strings`);
  return list;
}

function normalize(file: string, raw: unknown): PrimitiveDef {
  const def = asRecord(raw, file);
  const derived = def["derived"];
  return {
    ...(def as unknown as PrimitiveDef),
    // `derived: []` means "nothing derived"; normalise to an empty mapping.
    derived: Array.isArray(derived) ? {} : (derived as Readonly<Record<string, string>>),
    props: asRecord(def["props"], `${file} props`) as Readonly<Record<string, SchemaNode>>,
    tags: asStrings(def["tags"], `${file} tags`),
    factual: asStrings(def["factual"] ?? [], `${file} factual`),
    examples: asArray(def["examples"], `${file} examples`).map((e) =>
      asRecord(e, `${file} example`),
    ),
  };
}

/** Loads the primitives (everything but the catalog index), sorted by type. */
export function loadPrimitives(ctx: GeneratorContext): readonly PrimitiveDef[] {
  const files = ctx.loadDir(PRIMITIVES_DIR, ".yaml");
  return Object.entries(files)
    .filter(([file]) => file !== CATALOG_FILE)
    .map(([file, raw]) => normalize(file, raw))
    .sort((a, b) => (a.type < b.type ? -1 : 1));
}

export function loadCatalog(ctx: GeneratorContext): CatalogDef {
  return asRecord(
    ctx.load(`${PRIMITIVES_DIR}/${CATALOG_FILE}`),
    CATALOG_FILE,
  ) as unknown as CatalogDef;
}

function familyOf(catalog: CatalogDef): ReadonlyMap<string, string> {
  return new Map(
    Object.entries(catalog.families).flatMap(([family, types]) =>
      types.map((type) => [type, family] as const),
    ),
  );
}

/** Cross-checks the catalog index against the primitive files (R-05 §6). Returns the list of problems. */
export function catalogProblems(
  catalog: CatalogDef,
  primitives: readonly PrimitiveDef[],
): readonly string[] {
  const listed = familyOf(catalog);
  const present = new Map(primitives.map((p) => [p.type, p.family]));
  const missingFile = [...listed.keys()]
    .filter((t) => !present.has(t))
    .map((t) => `catalog lists "${t}" but no primitive file defines it`);
  const unlisted = [...present.keys()]
    .filter((t) => !listed.has(t))
    .map((t) => `primitive "${t}" is not listed in _catalog.yaml`);
  const wrongFamily = primitives
    .filter((p) => listed.has(p.type) && listed.get(p.type) !== p.family)
    .map(
      (p) =>
        `primitive "${p.type}" declares family "${p.family}" but the catalog says "${listed.get(p.type) ?? ""}"`,
    );
  const reserved = primitives
    .filter((p) => RESERVED_PROPS.some((key) => key in p.props))
    .map((p) => `primitive "${p.type}" declares a reserved prop (type/id)`);
  return [
    ...missingFile,
    ...unlisted,
    ...wrongFamily,
    ...reserved,
    ...tagProblems(catalog, primitives),
  ];
}

/** Every primitive tag and every interaction tag must come from the catalog vocabulary; every primitive needs a tag. */
function tagProblems(catalog: CatalogDef, primitives: readonly PrimitiveDef[]): readonly string[] {
  const known = new Set(Object.keys(catalog.tags));
  const untagged = primitives
    .filter((p) => p.tags.length === 0)
    .map((p) => `primitive "${p.type}" has no tags`);
  const unknown = primitives.flatMap((p) =>
    p.tags
      .filter((t) => !known.has(t))
      .map((t) => `primitive "${p.type}" uses undeclared tag "${t}"`),
  );
  const interaction = Object.entries(catalog.interactionTags).flatMap(([kind, tags]) =>
    tags
      .filter((t) => !known.has(t))
      .map((t) => `interactionTags.${kind} uses undeclared tag "${t}"`),
  );
  const representation = Object.entries(catalog.representationTags ?? {}).flatMap(([name, tags]) =>
    tags
      .filter((t) => !known.has(t))
      .map((t) => `representationTags.${name} uses undeclared tag "${t}"`),
  );
  return [...untagged, ...unknown, ...interaction, ...representation];
}

export function assertCatalogConsistent(
  catalog: CatalogDef,
  primitives: readonly PrimitiveDef[],
): void {
  const problems = catalogProblems(catalog, primitives);
  if (problems.length > 0)
    throw new ContractError(`Primitive catalog is inconsistent:\n- ${problems.join("\n- ")}`);
}

/** Wraps the props mapping as an object schema (all props optional: the contracts declare no required props). */
export function propsAsSchema(def: PrimitiveDef): SchemaNode {
  return asSchema(
    { type: "object", additionalProperties: false, properties: def.props },
    `${def.type} props`,
  );
}

/** The `id` rule of a primitive instance, taken from scene-spec so the two never drift. */
export function primitiveIdSchema(ctx: GeneratorContext): SchemaNode {
  const spec = asSchema(ctx.load("schemas/scene-spec.schema.yaml"), "scene-spec");
  const id = spec.properties?.["primitives"]?.items?.properties?.["id"];
  if (id === undefined)
    throw new ContractError("scene-spec: primitives.items.properties.id not found");
  return id;
}
