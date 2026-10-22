import { FONTS } from "../../catalog/index.js";
import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { charsFitting, ellipsize } from "../shared/ellipsis.js";
import { uiText } from "../shared/text.js";
import { ACCENT_SOFT, color, TEXT_INK, TEXT_MUTED, themed } from "../shared/tones.js";
import { calloutsAt } from "../callouts/items.js";
import type { RenderCtx } from "../types.js";
import type { TokenKind } from "./grammar.js";
import { highlight, type Token } from "./highlight.js";
import { spanLabels } from "./labels.js";
import { columnsBox, isShown, lineBox, PAD, rowTop, type CodeLayout } from "./layout.js";
import { placeCode, spanColumns } from "./place.js";
import type { CodeSource, CodeSpan } from "./source.js";

const ELLIPSIS = "…";
const DIMMED = 0.35;

/** Themeable syntax paints; the fallbacks keep 4.5:1 contrast on the light surface. */
const PAINTS: Readonly<Record<TokenKind, string>> = {
  keyword: themed("code-keyword", "#0b6e61"),
  string: themed("code-string", "#7a5a12"),
  number: themed("code-number", "#2f5f8f"),
  tag: themed("code-tag", "#2f5f8f"),
  comment: TEXT_MUTED,
  plain: TEXT_INK,
};

/** O(1) A run cut to the columns that fit, with its leading blanks moved into its column. Undefined when nothing shows. */
function visibleRun(token: Token, maxChars: number): Token | undefined {
  const text = token.text.trimStart();
  const col = token.col + token.text.length - text.length;
  if (text === "" || col >= maxChars) return undefined;
  const cut = col + text.length > maxChars;
  return {
    kind: token.kind,
    col,
    text: cut ? `${text.slice(0, maxChars - col - 1)}${ELLIPSIS}` : text,
  };
}

/** O(runs) One tspan per coloured run, each placed at its column so the monospace grid holds in any renderer. */
function codeText(tokens: readonly Token[], layout: CodeLayout, baseline: number): VNode[] {
  const runs = tokens.flatMap((t) => visibleRun(t, layout.maxChars) ?? []);
  if (runs.length === 0) return [];
  const spans = runs.map((r) =>
    h(
      "tspan",
      {
        x: layout.codeX + r.col * layout.charW,
        fill: PAINTS[r.kind],
        "font-style": r.kind === "comment" ? "italic" : undefined,
      },
      [r.text],
    ),
  );
  return [
    h(
      "text",
      {
        x: layout.codeX,
        y: baseline,
        "font-family": FONTS.mono,
        "font-size": layout.font,
        fill: TEXT_INK,
        style: "white-space: pre",
      },
      spans,
    ),
  ];
}

/** O(1) The wash and the left bar of a focused line. */
function focusBand(layout: CodeLayout, line: number): VNode[] {
  const box = lineBox(layout, line);
  if (!box) return [];
  return [
    h("rect", { x: box.x, y: box.y, width: box.w, height: box.h, fill: ACCENT_SOFT }),
    h("rect", { x: box.x, y: box.y, width: 2, height: box.h, fill: color("accent") }),
  ];
}

interface RowInput {
  readonly line: number;
  readonly tokens: readonly Token[];
  readonly source: CodeSource;
  readonly layout: CodeLayout;
}

/** O(runs) A visible line: focus band, line number and coloured code, faded when dimmed. */
function row({ line, tokens, source, layout }: RowInput): VNode {
  const baseline = rowTop(layout, line) + (layout.lineH + layout.font * 0.7) / 2;
  const number = h(
    "text",
    {
      x: layout.gutterRight,
      y: baseline,
      "text-anchor": "end",
      "font-family": FONTS.mono,
      "font-size": layout.font,
      fill: TEXT_MUTED,
    },
    [String(source.startLine + line)],
  );
  const dimmed = source.dim.has(line) && !source.focus.has(line);
  return h("g", { "data-line": source.startLine + line, opacity: dimmed ? DIMMED : undefined }, [
    ...(source.focus.has(line) ? focusBand(layout, line) : []),
    number,
    ...codeText(tokens, layout, baseline),
  ]);
}

/** O(1) A span's box: invisible but addressable, washed and outlined in the accent when selected. */
function spanNode(span: CodeSpan, source: CodeSource, layout: CodeLayout): VNode[] {
  const [from, to] = spanColumns(span, source);
  const box = columnsBox(layout, span.line, from, to);
  if (!box) return [];
  const selected = source.selected.has(span.id);
  return [
    h("rect", {
      "data-span": span.id,
      x: box.x,
      y: box.y,
      width: box.w,
      height: box.h,
      rx: 2,
      fill: color("accent"),
      "fill-opacity": selected ? 0.16 : 0,
      stroke: selected ? color("accent") : "none",
      "stroke-width": selected ? 1.5 : undefined,
    }),
  ];
}

/** O(text) Title, spans, their labels and the visible window of numbered, coloured lines (`data-lines-cut` counts the hidden ones). */
export function renderCode(props: Props, ctx: RenderCtx): VNode[] {
  const { source, layout } = placeCode(props, ctx);
  const tokens = highlight(source.lines.join("\n"), source.lang);
  const shown = Array.from({ length: layout.rows }, (_, k) => layout.first + k);
  const fit = charsFitting(layout.width - 2 * PAD, 12 * 0.6);
  const title =
    source.title === ""
      ? []
      : [uiText({ x: PAD, y: layout.titleY, "font-weight": 600 }, ellipsize(source.title, fit))];
  const spans = source.spans
    .filter((s) => isShown(layout, s.line))
    .flatMap((s) => spanNode(s, source, layout));
  const rows = shown.map((line) => row({ line, tokens: tokens[line] ?? [], source, layout }));
  const cut = source.lines.length - layout.rows;
  const id = asString(props["id"], "");
  const targeted = new Set(calloutsAt(ctx.primitives, id).map((c) => c.piece));
  return [
    h(
      "g",
      { "data-primitive": "code", "data-id": id, "data-lines-cut": cut > 0 ? cut : undefined },
      [...title, ...spans, ...rows, ...spanLabels(source, layout, targeted)],
    ),
  ];
}
