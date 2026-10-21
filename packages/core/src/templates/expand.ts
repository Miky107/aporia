import { CATALOG_RULES, PRIMITIVES } from "../../generated/primitives.js";
import { TEMPLATE_CATALOG, TEMPLATES, type TemplateDef } from "../../generated/templates.js";
import { runChecks } from "../checks/run.js";
import type { CheckResult } from "../checks/types.js";
import { SceneSpecSchema, type SceneSpec } from "../contracts.js";
import { freeVariables, parse, type Node } from "../expression/index.js";
import type { Catalog } from "../scene/catalog.js";
import { validateScene } from "../scene/validate.js";
import { checkHoles, fillSpec } from "./holes.js";
import { deriveHoles } from "./sample.js";

/** A request to fill a template: its id and the holes it names. */
export interface TemplateRequest {
  readonly id: string;
  readonly params: Readonly<Record<string, unknown>>;
}

export type ExpandResult =
  | {
      readonly ok: true;
      readonly spec: SceneSpec;
      readonly title: string;
      readonly checks: readonly CheckResult[];
    }
  | { readonly ok: false; readonly errors: readonly string[] };

type Holes =
  | {
      readonly ok: true;
      readonly values: Readonly<Record<string, unknown>>;
      readonly wrapped: ReadonlySet<string>;
    }
  | { readonly ok: false; readonly errors: readonly string[] };

const CATALOG: Catalog = { rules: CATALOG_RULES.rules, primitives: PRIMITIVES };
/** The only variable a template expression may use; every other name is fixed by the template. */
const VARIABLE = "x";

const fail = (errors: readonly string[]): ExpandResult => ({ ok: false, errors });

function templateOf(id: string): TemplateDef | undefined {
  const table: Readonly<Record<string, TemplateDef>> = TEMPLATES;
  return Object.hasOwn(table, id) ? table[id] : undefined;
}

function expressionHole(def: TemplateDef): string | undefined {
  const names = Object.keys(def.holes).filter((name) => def.holes[name]?.type === "expression");
  return names.length === 1 ? names[0] : undefined;
}

function parseExpression(
  name: string,
  source: string,
): { readonly ok: true; readonly ast: Node } | { readonly ok: false; readonly error: string } {
  const parsed = parse(source);
  if (!parsed.ok) return { ok: false, error: `hole "${name}": ${parsed.error.message}` };
  const stray = freeVariables(parsed.value).filter((variable) => variable !== VARIABLE);
  if (stray.length > 0)
    return { ok: false, error: `hole "${name}" may use only ${VARIABLE}, not ${stray.join(", ")}` };
  return { ok: true, ast: parsed.value };
}

/** Checks the holes, parses the expression and derives the rest. The values it returns cover every placeholder. */
function solveHoles(
  def: TemplateDef,
  id: string,
  params: Readonly<Record<string, unknown>>,
): Holes {
  const checked = checkHoles(def, params, TEMPLATE_CATALOG.limits.maxExpressionChars);
  if (!checked.ok) return checked;
  const exprName = expressionHole(def);
  if (exprName === undefined)
    return { ok: false, errors: [`template "${id}" must declare exactly one expression hole`] };
  const expr = parseExpression(exprName, String(params[exprName]));
  if (!expr.ok) return { ok: false, errors: [expr.error] };
  const { a, b } = params;
  if (typeof a !== "number" || typeof b !== "number")
    return { ok: false, errors: [`template "${id}" needs numeric holes a and b`] };
  const derived = deriveHoles(expr.ast, a, b);
  if (!derived.ok) return { ok: false, errors: [derived.error] };
  return { ok: true, values: { ...params, ...derived.value }, wrapped: new Set([exprName]) };
}

/** Parses the filled spec and runs the composition rules and the model checks on it. */
function verify(filled: unknown, title: string): ExpandResult {
  const parsed = SceneSpecSchema.safeParse(filled);
  if (!parsed.success)
    return fail(parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`));
  const spec = parsed.data;
  const validation = validateScene(spec, CATALOG);
  if (!validation.ok)
    return fail(
      validation.violations.map(
        (violation) => `${violation.rule} at ${violation.path}: ${violation.message}`,
      ),
    );
  const checks = runChecks(spec.model);
  const failed = checks.filter((check) => !check.ok);
  if (failed.length > 0)
    return fail(
      failed.map((check) => `check ${String(check.index)} (${check.kind}): ${check.message}`),
    );
  return { ok: true, spec, title, checks };
}

/**
 * Expands a template into a full SceneSpec. The result is validated by the same rules and model checks as a composed
 * scene, so a template can never produce a figure the compose path would reject. Pure: no model or I/O.
 */
export function expandTemplate(request: TemplateRequest): ExpandResult {
  const def = templateOf(request.id);
  if (!def) return fail([`unknown template "${request.id}"`]);
  const holes = solveHoles(def, request.id, request.params);
  if (!holes.ok) return fail(holes.errors);
  return verify(fillSpec(def.spec, holes.values, holes.wrapped), def.title);
}
