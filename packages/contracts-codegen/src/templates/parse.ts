import { z } from "zod";
import { ContractError } from "../schema/types.js";

const HOLE_NAME = /^[a-z][A-Za-z0-9]*$/;
const PLACEHOLDER = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g;

const Hole = z.looseObject({
  type: z.enum(["expression", "number", "integer", "string"]),
  range: z.tuple([z.number(), z.number()]).optional(),
  enum: z.array(z.string().min(1)).min(1).optional(),
  description: z.string().optional(),
});

const Template = z.looseObject({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  version: z.number().int().positive(),
  title: z.string().min(1),
  description: z.string().optional(),
  modelKind: z.literal("function").optional(),
  holes: z.record(z.string().regex(HOLE_NAME), Hole),
  spec: z.record(z.string(), z.unknown()),
});

const Catalog = z.looseObject({
  version: z.number().int().positive(),
  limits: z.looseObject({
    maxExpressionChars: z.number().int().positive(),
    maxSlices: z.number().int().positive(),
  }),
  derivedHoles: z.record(z.string().regex(HOLE_NAME), z.string().min(1)),
  templates: z.array(z.string().min(1)),
});

export type TemplateCatalog = z.infer<typeof Catalog>;
export type TemplateDoc = z.infer<typeof Template>;

/** Every `{{name}}` placeholder anywhere inside a JSON-like tree. */
export function placeholdersIn(node: unknown, out: Set<string> = new Set()): Set<string> {
  if (typeof node === "string") {
    for (const match of node.matchAll(PLACEHOLDER)) out.add(match[1] ?? "");
  } else if (Array.isArray(node)) {
    node.forEach((item) => placeholdersIn(item, out));
  } else if (typeof node === "object" && node !== null) {
    Object.values(node).forEach((value) => placeholdersIn(value, out));
  }
  return out;
}

function parseWith<T>(schema: z.ZodType<T>, raw: unknown, where: string): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ContractError(
      `${where}: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
    );
  }
  return parsed.data;
}

type HoleDoc = TemplateDoc["holes"][string];

/** A hole's range and enum only make sense for the type they bound; an integer hole needs a range. */
function typeProblems(name: string, hole: HoleDoc): string[] {
  const numeric = hole.type === "number" || hole.type === "integer";
  const problems: string[] = [];
  if (hole.range !== undefined && !numeric)
    problems.push(`hole "${name}": range needs a number or integer type`);
  if (hole.enum !== undefined && hole.type !== "string")
    problems.push(`hole "${name}": enum needs a string type`);
  if (hole.type === "integer" && hole.range === undefined)
    problems.push(`hole "${name}": an integer hole needs a range`);
  return problems;
}

/** A range is ascending and ends at or below the catalog's slice limit. */
function rangeProblems(name: string, hole: HoleDoc, catalog: TemplateCatalog): string[] {
  const range = hole.range;
  if (range === undefined || (range[0] <= range[1] && range[1] <= catalog.limits.maxSlices))
    return [];
  return [
    `hole "${name}": range must be ascending and end at or below maxSlices (${String(catalog.limits.maxSlices)})`,
  ];
}

function holeProblems(name: string, hole: HoleDoc, catalog: TemplateCatalog): string[] {
  return [...typeProblems(name, hole), ...rangeProblems(name, hole, catalog)];
}

/** Holes and derived holes must agree: no derived name is declared, and every placeholder names a known hole. */
function referenceProblems(doc: TemplateDoc, catalog: TemplateCatalog): string[] {
  const declared = Object.keys(doc.holes);
  const derived = Object.keys(catalog.derivedHoles);
  const used = placeholdersIn(doc.spec);
  const known = new Set([...declared, ...derived]);
  return [
    ...declared
      .filter((name) => derived.includes(name))
      .map((name) => `hole "${name}" is derived and may not be declared`),
    ...[...used]
      .filter((name) => !known.has(name))
      .map((name) => `{{${name}}} is neither a hole nor a derived hole`),
    ...declared
      .filter((name) => !used.has(name))
      .map((name) => `hole "${name}" is never used in spec`),
  ];
}

function problemsOf(id: string, doc: TemplateDoc, catalog: TemplateCatalog): string[] {
  const idProblems = doc.id === id ? [] : [`id "${doc.id}" does not match its file name`];
  const holes = Object.entries(doc.holes).flatMap(([name, hole]) =>
    holeProblems(name, hole, catalog),
  );
  return [...idProblems, ...holes, ...referenceProblems(doc, catalog)];
}

/** Parses `_catalog.yaml` and every listed template; throws a ContractError naming each problem. */
export function parseTemplates(
  catalogRaw: unknown,
  docs: Readonly<Record<string, unknown>>,
): { readonly catalog: TemplateCatalog; readonly templates: readonly TemplateDoc[] } {
  const catalog = parseWith(Catalog, catalogRaw, "templates/_catalog.yaml");
  const files = Object.keys(docs)
    .filter((name) => !name.startsWith("_"))
    .map((name) => name.replace(/\.yaml$/, ""));
  const unlisted = files
    .filter((id) => !catalog.templates.includes(id))
    .map((id) => `templates/${id}.yaml is not listed in _catalog.yaml`);
  const absent = catalog.templates
    .filter((id) => !files.includes(id))
    .map((id) => `templates/${id}.yaml is listed but missing`);
  const problems = [...unlisted, ...absent];
  const templates = catalog.templates
    .filter((id) => files.includes(id))
    .map((id) => {
      const doc = parseWith(Template, docs[`${id}.yaml`], `templates/${id}.yaml`);
      problems.push(
        ...problemsOf(id, doc, catalog).map((problem) => `templates/${id}.yaml: ${problem}`),
      );
      return doc;
    });
  if (problems.length > 0)
    throw new ContractError(`templates invalid:\n- ${problems.join("\n- ")}`);
  return { catalog, templates };
}
