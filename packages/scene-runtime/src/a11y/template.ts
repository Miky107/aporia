import { formatNumber } from "../format/number.js";

export type Scope = Readonly<Record<string, unknown>>;

const SLOT = /\{([^{}]+)\}/g;
const TERNARY = /^(.+?)\s*\?\s*'([^']*)'\s*:\s*'([^']*)'$/;
const PATH_TOKEN = /[^.[\]]+/g;

function lookup(scope: unknown, path: string): unknown {
  const tokens = path.match(PATH_TOKEN) ?? [];
  return tokens.reduce<unknown>((current, token) => {
    if (current === null || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[token];
  }, scope);
}

function isPoint(value: unknown): value is { x: number; y: number } {
  return typeof value === "object" && value !== null && "x" in value && "y" in value;
}

/** Human text for a template value: numbers by locale, points as (x, y), arrays joined. */
export function render(value: unknown): string {
  if (typeof value === "number") return formatNumber(value);
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "sí" : "no";
  if (Array.isArray(value)) return value.map(render).join(", ");
  if (isPoint(value)) return `(${render(value.x)}, ${render(value.y)})`;
  return "—";
}

const truthy = (value: unknown): boolean => value !== undefined && value !== 0 && value !== false && value !== "";

function fillSlot(expression: string, scope: Scope): string {
  const ternary = TERNARY.exec(expression);
  if (ternary) {
    const [, condition = "", whenTrue = "", whenFalse = ""] = ternary;
    return truthy(lookup(scope, condition.trim())) ? whenTrue : whenFalse;
  }
  return render(lookup(scope, expression.trim()));
}

/** Fills the `a11y.describe` template of a primitive contract: `{path}`, `{a[0]}`, `{x.length}`, `{p ? 'a' : 'b'}`. */
export function fillDescribe(template: string, scope: Scope): string {
  return template.replace(SLOT, (_, expression: string) => fillSlot(expression, scope));
}
