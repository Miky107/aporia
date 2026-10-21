import type { TemplateDef, TemplateHole } from "../../generated/templates.js";

/** Numbers beyond this magnitude would print in exponent form, which the expression tokenizer does not read. */
const MAX_MAGNITUDE = 1e9;
const WHOLE = /^\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}$/;
const EMBEDDED = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g;

export type HoleCheck =
  | { readonly ok: true; readonly values: Readonly<Record<string, unknown>> }
  | { readonly ok: false; readonly errors: readonly string[] };

/** A plain decimal with at most ten fraction digits and no trailing zeros. */
export function formatNumber(value: number): string {
  return value.toFixed(10).replace(/\.?0+$/, "");
}

function numberProblem(name: string, hole: TemplateHole, value: unknown): string | undefined {
  const kind = hole.type === "integer" ? "an integer" : "a number";
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > MAX_MAGNITUDE)
    return `hole "${name}" must be ${kind}`;
  if (hole.type === "integer" && !Number.isInteger(value)) return `hole "${name}" must be ${kind}`;
  const range = hole.range;
  if (range && (value < range[0] || value > range[1]))
    return `hole "${name}" must lie within [${String(range[0])}, ${String(range[1])}]`;
  return undefined;
}

function stringProblem(name: string, hole: TemplateHole, value: unknown): string | undefined {
  if (typeof value !== "string") return `hole "${name}" must be a string`;
  if (hole.enum && !hole.enum.includes(value))
    return `hole "${name}" must be one of ${hole.enum.join(", ")}`;
  return undefined;
}

function problemOf(
  name: string,
  hole: TemplateHole,
  value: unknown,
  maxChars: number,
): string | undefined {
  if (hole.type === "expression") {
    const ok = typeof value === "string" && value.trim() !== "" && value.length <= maxChars;
    return ok
      ? undefined
      : `hole "${name}" must be an expression of 1 to ${String(maxChars)} characters`;
  }
  if (hole.type === "string") return stringProblem(name, hole, value);
  return numberProblem(name, hole, value);
}

/** Checks the request's holes against the template: every hole present, nothing unknown, each value of its declared type. */
export function checkHoles(
  def: TemplateDef,
  params: Readonly<Record<string, unknown>>,
  maxChars: number,
): HoleCheck {
  const declared = Object.entries(def.holes);
  const missing = declared
    .filter(([name]) => !Object.hasOwn(params, name))
    .map(([name]) => `missing hole "${name}"`);
  const unknown = Object.keys(params)
    .filter((name) => !Object.hasOwn(def.holes, name))
    .map((name) => `unknown hole "${name}"`);
  const invalid = declared
    .filter(([name]) => Object.hasOwn(params, name))
    .map(([name, hole]) => problemOf(name, hole, params[name], maxChars))
    .filter((problem): problem is string => problem !== undefined);
  const errors = [...missing, ...unknown, ...invalid];
  return errors.length > 0 ? { ok: false, errors } : { ok: true, values: params };
}

function valueOf(name: string, values: Readonly<Record<string, unknown>>): unknown {
  if (!Object.hasOwn(values, name))
    throw new Error(`template placeholder {{${name}}} has no value`);
  return values[name];
}

/** Text form of a hole inside a longer string: numbers as decimals, negatives and expressions in parentheses. */
function embed(name: string, value: unknown, wrapped: ReadonlySet<string>): string {
  if (typeof value === "number")
    return value < 0 ? `(${formatNumber(value)})` : formatNumber(value);
  if (typeof value === "string") return wrapped.has(name) ? `(${value})` : value;
  throw new Error(`template placeholder {{${name}}} cannot be embedded in text`);
}

function fillString(
  text: string,
  values: Readonly<Record<string, unknown>>,
  wrapped: ReadonlySet<string>,
): unknown {
  const whole = WHOLE.exec(text);
  if (whole?.[1] !== undefined) return valueOf(whole[1], values);
  return text.replace(EMBEDDED, (_match, name: string) =>
    embed(name, valueOf(name, values), wrapped),
  );
}

/**
 * Replaces placeholders in a template spec. A whole-string placeholder takes the value's type (a number stays a number);
 * a placeholder inside longer text takes its text form. `wrapped` names the expression holes, which are parenthesised.
 */
export function fillSpec(
  node: unknown,
  values: Readonly<Record<string, unknown>>,
  wrapped: ReadonlySet<string>,
): unknown {
  if (typeof node === "string") return fillString(node, values, wrapped);
  if (Array.isArray(node)) return node.map((item: unknown) => fillSpec(item, values, wrapped));
  if (typeof node === "object" && node !== null) {
    return Object.fromEntries(
      Object.entries(node).map(([key, value]) => [key, fillSpec(value, values, wrapped)]),
    );
  }
  return node;
}
