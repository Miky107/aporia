import { asNumber, asString, isRecord, RenderError, type Props } from "../../props/read.js";
import { recordsOf, stringsOf } from "../shared/records.js";
import { frameText } from "../text-frame/frame.js";
import type { TextLayout } from "../text-frame/layout.js";
import type { RenderCtx } from "../types.js";

export const MAX_SPANS = 80;

export interface Span {
  readonly id: string;
  readonly start: number;
  readonly end: number;
  readonly role: string;
  /** Authored tone, or empty for the role cycle. */
  readonly tone: string;
  readonly hidden: boolean;
}

export interface Link {
  readonly from: string;
  readonly to: string;
  readonly label: string;
}

/** The text-frame an annotated-text sits on. */
export interface Target {
  readonly text: string;
  readonly layout: TextLayout;
  /** Pixels kept on the right of the text for role tags. */
  readonly gutter: number;
}

/** O(1) the text and wrapped layout of the `on` text-frame, found through `ctx.primitives`. */
export function targetOf(props: Props, ctx: RenderCtx): Target {
  const on = asString(props["on"], "");
  const frame = ctx.primitives.find((p) => p["type"] === "text-frame" && p["id"] === on);
  if (!frame) throw new RenderError(`annotated-text.on must name a text-frame (got "${on}")`);
  return frameText(frame, ctx);
}

function anchorRange(anchor: Props, text: string): [number, number] | undefined {
  const quote = asString(anchor["quote"], "");
  if (quote === "") return undefined;
  let from = -1;
  for (let n = Math.max(asNumber(anchor["occurrence"], 1), 1); n > 0; n -= 1) {
    from = text.indexOf(quote, from + 1);
    if (from < 0) return undefined;
  }
  return [from, from + quote.length];
}

function rangeOf(raw: Props, text: string): [number, number] | undefined {
  const anchored = isRecord(raw["anchor"]) ? anchorRange(raw["anchor"], text) : undefined;
  if (anchored) return anchored;
  const start = asNumber(raw["start"], Number.NaN);
  const end = asNumber(raw["end"], Number.NaN);
  return Number.isFinite(start) && Number.isFinite(end) ? [start, end] : undefined;
}

const isSpace = (ch: string | undefined): boolean => ch === undefined || /\s/.test(ch);

/**
 * O(len) widens a range to whole words, the same unit the text-frame wraps on: a range that starts or ends inside a
 * word covers that word entirely, and a range with no word characters collapses to an empty range.
 */
export function wordRange(text: string, start: number, end: number): [number, number] {
  let from = start;
  let to = end;
  while (from < to && isSpace(text[from])) from += 1;
  while (to > from && isSpace(text[to - 1])) to -= 1;
  if (from === to) return [from, from];
  while (from > 0 && !isSpace(text[from - 1])) from -= 1;
  while (to < text.length && !isSpace(text[to])) to += 1;
  return [from, to];
}

/** O(n) spans clamped to the text and widened to word boundaries, non-empty, unique by id (first wins), at most 80; `hidden` marks the ones to omit. */
export function spansOf(props: Props, text: string): Span[] {
  const hiddenIds = new Set(stringsOf(props["hidden"]));
  const seen = new Set<string>();
  const out: Span[] = [];
  for (const raw of recordsOf(props["spans"]).slice(0, MAX_SPANS)) {
    const id = asString(raw["id"], "");
    const range = rangeOf(raw, text);
    if (!range || seen.has(id)) continue;
    const clampedStart = Math.min(Math.max(Math.trunc(range[0]), 0), text.length);
    const clampedEnd = Math.min(Math.max(Math.trunc(range[1]), 0), text.length);
    const [start, end] = wordRange(text, clampedStart, clampedEnd);
    if (end <= start) continue;
    seen.add(id);
    out.push({
      id,
      start,
      end,
      role: asString(raw["role"], ""),
      tone: asString(raw["tone"], ""),
      hidden: hiddenIds.has(id) || raw["hidden"] === true,
    });
  }
  return out;
}

/** O(m) links as authored, each with a label that may be empty. */
export const linksOf = (props: Props): Link[] =>
  recordsOf(props["links"]).map((l) => ({
    from: asString(l["from"], ""),
    to: asString(l["to"], ""),
    label: asString(l["label"], ""),
  }));
