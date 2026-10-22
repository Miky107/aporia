import { evalTextExpr, parseTextExpr } from "@aporia/core";
import { asString, type Props } from "../../props/read.js";
import type { DerivedValue, RenderCtx } from "../types.js";
import { isDerivedRef, resolveValue } from "../shared/value.js";

/** Units printed right after the number, as typography sets them: `10/10`, `48%`, `30°`. */
const TIGHT_UNIT = /^[/%°′″‰]/;
/** A symbol-like label (`x`, `sum`, `f(x₀)`, `x(t)`): it reads as an equation, `x = 2`; anything longer as `label: 2`. */
const SYMBOL = /^(?:\S{1,5}|\S{1,4}\([^)\s]{1,6}\))$/u;
const TEMPLATE_KEY = /\{(label|value|unit)\}/g;

/** O(|value|) True when the value is a text expression (`"$t > 2 ? 'cruise' : 'climb'"` or a quoted literal). */
export const isTextValue = (value: unknown): value is string =>
  typeof value === "string" && value.includes("'");

/**
 * O(expr) What the readout reads: the text a text expression picks, a derived value as it is (a primitive may publish
 * a word), else the number of the expression, `$param` or `sim.*`.
 */
export function readingOf(value: unknown, ctx: RenderCtx): DerivedValue {
  if (isTextValue(value)) return evalTextExpr(parseTextExpr(value), (s) => ctx.evalExpr(s));
  if (typeof value === "string" && isDerivedRef(value)) {
    const [id = "", key = ""] = value.split(".");
    const found = ctx.derived.get(id)?.[key];
    if (typeof found === "string") return found;
  }
  return resolveValue(value, ctx);
}

/** O(1) The value with its unit: a space between them, none before `/ % ° ′ ″ ‰`. */
export const withUnit = (value: string, unit: string): string =>
  unit === "" ? value : TIGHT_UNIT.test(unit) ? `${value}${unit}` : `${value} ${unit}`;

/** O(1) Label and value: `x = 2` for a symbol, `label 2` after a label ending in `=` or `:`, else `label: 2`. */
export function joinLabel(label: string, value: string): string {
  const trimmed = label.trim();
  if (trimmed === "") return value;
  if (/[=:]$/.test(trimmed)) return `${trimmed} ${value}`;
  return SYMBOL.test(trimmed) ? `${trimmed} = ${value}` : `${trimmed}: ${value}`;
}

/** O(|format|) The line a readout prints: its `format` template (`{label}`, `{value}`, `{unit}`) or the default join. */
export function readoutLine(props: Props, value: string, unit: string): string {
  const label = asString(props["label"], "");
  const format = asString(props["format"], "");
  if (format === "") return joinLabel(label, withUnit(value, unit));
  const parts: Record<string, string> = { label, value, unit };
  return format.replace(TEMPLATE_KEY, (_, key: string) => parts[key] ?? "").trim();
}
