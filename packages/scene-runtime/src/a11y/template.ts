import type { Lang } from "../i18n/lang.js";
import { messagesOf } from "../i18n/messages.js";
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

/** Human text for a template value in a language: numbers by locale, booleans as words, points as (x, y), arrays joined. */
export function render(value: unknown, lang: Lang): string {
  if (typeof value === "number") return formatNumber(value, lang);
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? messagesOf(lang).yes : messagesOf(lang).no;
  if (Array.isArray(value)) return value.map((v) => render(v, lang)).join(", ");
  if (isPoint(value)) return `(${render(value.x, lang)}, ${render(value.y, lang)})`;
  return "—";
}

const truthy = (value: unknown): boolean => value !== undefined && value !== 0 && value !== false && value !== "";

function fillSlot(expression: string, scope: Scope, lang: Lang): string {
  const ternary = TERNARY.exec(expression);
  if (ternary) {
    const [, condition = "", whenTrue = "", whenFalse = ""] = ternary;
    return truthy(lookup(scope, condition.trim())) ? whenTrue : whenFalse;
  }
  return render(lookup(scope, expression.trim()), lang);
}

/** Fills the `a11y.describe` template of a primitive contract: `{path}`, `{a[0]}`, `{x.length}`, `{p ? 'a' : 'b'}`. */
export function fillDescribe(template: string, scope: Scope, lang: Lang): string {
  return template.replace(SLOT, (_, expression: string) => fillSlot(expression, scope, lang));
}
