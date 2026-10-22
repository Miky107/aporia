import { asNumber, asString, RenderError, type Props } from "../../props/read.js";
import { recordsOf, stringsOf } from "../shared/records.js";
import { resolveValue } from "../shared/value.js";
import type { RenderCtx } from "../types.js";

/** An addressable fragment: a whole line (`from`/`to` absent) or columns [from, to) of it. `line` is a 0-based index. */
export interface CodeSpan {
  readonly id: string;
  readonly line: number;
  readonly from: number | undefined;
  readonly to: number | undefined;
  readonly label: string;
}

/** A code block as the renderer reads it. Line sets hold 0-based indexes of the text. */
export interface CodeSource {
  readonly lang: string;
  readonly title: string;
  readonly lines: readonly string[];
  readonly startLine: number;
  readonly spans: readonly CodeSpan[];
  readonly focus: ReadonlySet<number>;
  readonly dim: ReadonlySet<number>;
  readonly selected: ReadonlySet<string>;
}

/** O(1) The text, with Windows line ends read as plain ones; RenderError without any. */
export function textOfCode(props: Props): string {
  const text = asString(props["text"], "");
  if (text === "") throw new RenderError("code.text must be a non-empty string");
  return text.replaceAll("\r\n", "\n");
}

/** O(items) 0-based indexes of the listed lines (numbers, or expressions such as `$step`) that the text has. */
function linesOf(value: unknown, count: number, ctx: RenderCtx): Set<number> {
  const items = Array.isArray(value) ? (value as unknown[]) : [];
  const lines = items
    .filter((v) => typeof v === "number" || typeof v === "string")
    .map((v) => Math.round(resolveValue(v, ctx)) - 1);
  return new Set(lines.filter((i) => i >= 0 && i < count));
}

const optionalInt = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isInteger(value) ? value : undefined;

/** O(spans) Spans of lines the text has. */
function spansOf(props: Props, count: number): CodeSpan[] {
  return recordsOf(props["spans"])
    .map((s) => ({
      id: asString(s["id"], ""),
      line: asNumber(s["line"], 0) - 1,
      from: optionalInt(s["from"]),
      to: optionalInt(s["to"]),
      label: asString(s["label"], ""),
    }))
    .filter((s) => s.id !== "" && s.line >= 0 && s.line < count);
}

const selectedOf = (value: unknown): Set<string> =>
  new Set(typeof value === "string" ? [value] : stringsOf(value));

/** O(text + spans + listed lines) The block its props describe. */
export function codeOf(props: Props, ctx: RenderCtx): CodeSource {
  const lines = textOfCode(props).split("\n");
  return {
    lang: asString(props["lang"], "plain"),
    title: asString(props["title"], ""),
    lines,
    startLine: Math.max(Math.round(asNumber(props["startLine"], 1)), 1),
    spans: spansOf(props, lines.length),
    focus: linesOf(props["focus"], lines.length, ctx),
    dim: linesOf(props["dim"], lines.length, ctx),
    selected: selectedOf(props["selected"]),
  };
}
