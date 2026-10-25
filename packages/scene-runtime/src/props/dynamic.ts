/**
 * Props that change every frame with the params: `toneWhen` (a tone chosen by a condition) and `{{ expr }}` /
 * `{{ expr | digits }}` text templates. Resolved once per primitive before it derives and renders, so every renderer
 * sees plain props (a `tone` string, finished text) and needs no code of its own. Shared by all primitives.
 */
import { evalTextExpr, fillTemplate, type TemplateSlot } from "@aporia/core";
import { formatNumber, formatReadout } from "../format/number.js";
import type { Locale } from "../i18n/locale.js";
import type { ExpressionEvaluator } from "../model/evaluator.js";
import type { Props } from "./read.js";

/** What resolving dynamic props needs from the render context. */
export interface DynamicCtx {
  readonly evalExpr: ExpressionEvaluator;
  readonly locale: Locale;
}

/** `toneWhen: { when, then, else? }` as written in the spec. */
export interface ToneWhen {
  readonly when: string;
  readonly then: string;
  readonly else?: string;
}

const isRecord = (v: unknown): v is Readonly<Record<string, unknown>> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Same depth core checks (items, cells, nodes). */
const WALK_DEPTH = 4;
/** Prose and code shown as written: their braces are content. */
const LITERAL_PROPS: ReadonlySet<string> = new Set(["code", "source", "lines", "composition"]);

/** The rule when `value` is a readable `toneWhen`. */
export function toneWhenOf(value: unknown): ToneWhen | undefined {
  if (!isRecord(value) || typeof value["when"] !== "string" || typeof value["then"] !== "string")
    return undefined;
  return typeof value["else"] === "string"
    ? { when: value["when"], then: value["then"], else: value["else"] }
    : { when: value["when"], then: value["then"] };
}

/**
 * O(expression) The tone for this frame: `then` when the condition is true (non-zero, finite), else `else`, else
 * `fallback` (the primitive's own `tone`). A condition that cannot be evaluated keeps the fallback.
 */
export function resolveToneWhen(
  rule: ToneWhen,
  evaluate: ExpressionEvaluator,
  fallback: string | undefined,
): string | undefined {
  let truth: number;
  try {
    truth = evaluate(rule.when);
  } catch {
    return fallback;
  }
  if (Number.isFinite(truth) && truth !== 0) return rule.then;
  return rule.else ?? fallback;
}

/** O(slot) One slot's text: a text expression's branch, or the number in the reader's locale. Unreadable slots read "?". */
function fillSlot(slot: TemplateSlot, ctx: DynamicCtx): string {
  try {
    if (slot.text.kind === "cond") return evalTextExpr(slot.text, (s) => ctx.evalExpr(s));
    const value = ctx.evalExpr(slot.source);
    return slot.digits === undefined
      ? formatNumber(value, ctx.locale)
      : formatReadout(value, ctx.locale, slot.digits);
  } catch {
    return "?";
  }
}

/** O(length) The text with its `{{ … }}` slots filled for this frame. */
export const fillText = (text: string, ctx: DynamicCtx): string =>
  fillTemplate(text, (slot) => fillSlot(slot, ctx));

/** O(nested values) `value` with templates filled; the same reference when nothing changed. */
function walk(value: unknown, ctx: DynamicCtx, level: number): unknown {
  if (typeof value === "string") return fillText(value, ctx);
  if (level >= WALK_DEPTH) return value;
  if (Array.isArray(value)) {
    const next = value.map((v) => walk(v, ctx, level + 1));
    return next.some((v, k) => v !== value[k]) ? next : value;
  }
  if (!isRecord(value)) return value;
  return walkRecord(value, ctx, level);
}

function walkRecord(
  value: Readonly<Record<string, unknown>>,
  ctx: DynamicCtx,
  level: number,
): Readonly<Record<string, unknown>> {
  let changed = false;
  const next: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    const filled = LITERAL_PROPS.has(key) ? v : walk(v, ctx, level + 1);
    changed ||= filled !== v;
    next[key] = filled;
  }
  return changed ? next : value;
}

/**
 * O(props) The primitive's props for this frame: `toneWhen` resolved into `tone` (and removed), text templates
 * filled. Returns `props` itself when it has neither, so clean primitives cost nothing.
 */
export function resolveDynamicProps(props: Props, ctx: DynamicCtx): Props {
  const rule = toneWhenOf(props["toneWhen"]);
  const base = rule ? withTone(props, rule, ctx) : props;
  const filled = walkRecord(base, ctx, -1);
  return filled === props ? props : filled;
}

function withTone(props: Props, rule: ToneWhen, ctx: DynamicCtx): Props {
  const own = typeof props["tone"] === "string" ? props["tone"] : undefined;
  const tone = resolveToneWhen(rule, ctx.evalExpr, own);
  const rest = Object.fromEntries(Object.entries(props).filter(([key]) => key !== "toneWhen"));
  return tone === undefined ? rest : { ...rest, tone };
}
