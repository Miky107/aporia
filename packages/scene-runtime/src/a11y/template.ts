import { hiddenOf, listOf, templateOf, type Locale } from "../i18n/locale.js";
import type { MessageKey } from "../i18n/messages.js";
import { formatNumber } from "../format/number.js";

export type Scope = Readonly<Record<string, unknown>>;

const SLOT = /\{([^{}]+)\}/g;
const TERNARY = /^(.+?)\s*\?\s*'([^']*)'\s*:\s*'([^']*)'$/;
const PATH_TOKEN = /[^.[\]]+/g;
/** A slot that reads a primitive's derived values (`derived.value`, `derived.differs ? 'a' : 'b'`). */
const DERIVED_SLOT = /\bderived[.[]/;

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

/** Human text for a template value: numbers and lists by locale, booleans as words, points as (x, y). */
export function render(value: unknown, locale: Locale): string {
  if (typeof value === "number") return formatNumber(value, locale);
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return templateOf(locale, value ? "value.yes" : "value.no");
  if (Array.isArray(value))
    return listOf(
      locale,
      value.map((v) => render(v, locale)),
    );
  if (isPoint(value)) return `(${render(value.x, locale)}, ${render(value.y, locale)})`;
  return "—";
}

const truthy = (value: unknown): boolean =>
  value !== undefined && value !== 0 && value !== false && value !== "";

function fillSlot(expression: string, scope: Scope, locale: Locale): string {
  if (locale.hidesDerived === true && DERIVED_SLOT.test(expression)) return hiddenOf(locale);
  const ternary = TERNARY.exec(expression);
  if (ternary) {
    const [, condition = "", whenTrue = "", whenFalse = ""] = ternary;
    return truthy(lookup(scope, condition.trim())) ? whenTrue : whenFalse;
  }
  return render(lookup(scope, expression.trim()), locale);
}

/** O(|template|) Fills a template (a derived slot is the hidden mark when the locale hides derived values): `{path}`, `{a[0]}`, `{x.length}`, `{p ? 'a' : 'b'}`. */
export function fillDescribe(template: string, scope: Scope, locale: Locale): string {
  return template.replace(SLOT, (_, expression: string) => fillSlot(expression, scope, locale));
}

/** O(|template|) A catalog message in the locale (the host's translation, else English), its slots filled from the scope. */
export const message = (key: MessageKey, scope: Scope, locale: Locale): string =>
  fillDescribe(templateOf(locale, key), scope, locale);
