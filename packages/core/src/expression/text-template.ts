/**
 * Text templates: any text a figure shows may embed live values as `{{ expression }}` or `{{ expression | digits }}`
 * ("P {{$p | 1}} mW", "ER {{$er | 2}} dB"). The slot is a scene expression (a number, formatted in the reader's
 * locale) or a text expression whose branches are quoted literals ("{{$ok ? 'passes' : 'fails'}}"), so nothing but
 * numbers and those literals can ever be shown.
 */
import { parseTextExpr, textConditions, type TextExpr } from "./text-expr.js";

/** One `{{ … }}` slot of a template. */
export interface TemplateSlot {
  /** The whole slot as written, braces included. */
  readonly raw: string;
  /** The expression inside, without the digits suffix. */
  readonly source: string;
  /** Fraction digits after `|`, when given. */
  readonly digits: number | undefined;
  /** The slot read as a text expression; `literal` when it is a plain numeric expression. */
  readonly text: TextExpr;
}

const SLOT = /\{\{([^{}]{1,400})\}\}/g;
/** A trailing `| n` that is not part of `||`. */
const DIGITS = /^([\s\S]*?[^|])\|\s*(\d)\s*$/;
const MAX_SLOTS = 8;

function slotOf(raw: string, inner: string): TemplateSlot {
  const match = DIGITS.exec(inner);
  const source = (match?.[1] ?? inner).trim();
  return {
    raw,
    source,
    digits: match?.[2] === undefined ? undefined : Number(match[2]),
    text: parseTextExpr(source),
  };
}

/** O(length) The slots of a template, in order (at most 8). */
export function templateSlots(text: string): TemplateSlot[] {
  if (!text.includes("{{")) return [];
  return [...text.matchAll(SLOT)].slice(0, MAX_SLOTS).map((m) => slotOf(m[0], m[1] ?? ""));
}

/** O(slots) The numeric expressions a template evaluates: numeric slots and the conditions of text slots. */
export const templateSources = (text: string): string[] =>
  templateSlots(text).flatMap((slot) =>
    slot.text.kind === "cond" ? textConditions(slot.text) : [slot.source],
  );

/** O(length) The text with every slot (the first 8) replaced by what `fill` returns for it. */
export function fillTemplate(text: string, fill: (slot: TemplateSlot) => string): string {
  if (!text.includes("{{")) return text;
  let count = 0;
  return text.replace(SLOT, (raw: string, inner: string) => {
    count += 1;
    return count > MAX_SLOTS ? raw : fill(slotOf(raw, inner));
  });
}
