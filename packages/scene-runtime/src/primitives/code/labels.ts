import { FONTS } from "../../catalog/index.js";
import { h, type VNode } from "../../vdom/index.js";
import { charsFitting, ellipsize } from "../shared/ellipsis.js";
import { TEXT_MUTED } from "../shared/tones.js";
import { columnsBox, isShown, PAD, rowTop, type CodeLayout } from "./layout.js";
import { spanColumns } from "./place.js";
import type { CodeSource, CodeSpan } from "./source.js";

const LABEL_FONT = 10.5;
/** Average advance of the UI face as a fraction of its size, and the space kept clear of the code. */
const LABEL_ADVANCE = 0.55;
const GAP = 12;
/** A label shorter than this many characters says nothing; the row keeps its code alone. */
const MIN_CHARS = 4;
const SEPARATOR = " · ";

/** O(1) Right edge of the labels: just inside the frame, where a callout leader lands. */
export const labelEdge = (layout: CodeLayout): number => layout.width - PAD;

/** O(line) Where a row's code ends: its last painted non-blank column. */
function codeEnd(source: CodeSource, layout: CodeLayout, line: number): number {
  const chars = Math.min((source.lines[line] ?? "").trimEnd().length, layout.maxChars);
  return layout.codeX + chars * layout.charW;
}

/** O(spans) The labelled spans of each visible line, in column order. */
function labelledRows(source: CodeSource, layout: CodeLayout): Map<number, CodeSpan[]> {
  const rows = new Map<number, CodeSpan[]>();
  for (const span of source.spans) {
    if (span.label === "" || !isShown(layout, span.line)) continue;
    rows.set(span.line, [...(rows.get(span.line) ?? []), span]);
  }
  for (const spans of rows.values()) spans.sort((a, b) => (a.from ?? 0) - (b.from ?? 0));
  return rows;
}

/**
 * O(1) A faint dotted guide from the end of a span to `end`, tying it to a leader on the right. It runs along the gap
 * under the row, so it never strikes through the code after the span.
 */
function guide(span: CodeSpan, source: CodeSource, layout: CodeLayout, end: number): VNode[] {
  const [from, to] = spanColumns(span, source);
  const box = columnsBox(layout, span.line, from, to);
  if (!box || end - (box.x + box.w) < GAP) return [];
  const y = box.y + box.h;
  return [
    h("line", {
      "data-span-guide": span.id,
      x1: box.x + box.w + 2,
      y1: y,
      x2: end,
      y2: y,
      stroke: TEXT_MUTED,
      "stroke-opacity": 0.5,
      "stroke-width": 1,
      "stroke-dasharray": "1 3",
    }),
  ];
}

/** O(chars) The text a row's labels show in the room its code leaves; empty when it would not read. */
function labelText(spans: readonly CodeSpan[], source: CodeSource, layout: CodeLayout): string {
  const room = labelEdge(layout) - codeEnd(source, layout, spans[0]?.line ?? 0) - GAP;
  const fit = charsFitting(room, LABEL_FONT * LABEL_ADVANCE);
  return fit < MIN_CHARS ? "" : ellipsize(spans.map((s) => s.label).join(SEPARATOR), fit);
}

/** O(chars) The muted label of a row's spans, right-aligned at the frame's edge. */
function rowLabel(spans: readonly CodeSpan[], source: CodeSource, layout: CodeLayout): VNode[] {
  const text = labelText(spans, source, layout);
  if (text === "") return [];
  const line = spans[0]?.line ?? 0;
  return [
    h(
      "text",
      {
        "data-span-label": spans.map((s) => s.id).join(" "),
        x: labelEdge(layout),
        y: rowTop(layout, line) + (layout.lineH + LABEL_FONT * 0.7) / 2,
        "text-anchor": "end",
        "font-family": FONTS.ui,
        "font-size": LABEL_FONT,
        fill: TEXT_MUTED,
      },
      [text],
    ),
  ];
}

/** O(chars) Where a row's label starts (the frame's edge when the row shows none). */
function labelStart(spans: readonly CodeSpan[], source: CodeSource, layout: CodeLayout): number {
  const chars = labelText(spans, source, layout).length;
  return labelEdge(layout) - (chars === 0 ? 0 : chars * LABEL_FONT * LABEL_ADVANCE + GAP / 2);
}

/**
 * O(spans + chars) Span labels at the right of their rows, and a dotted guide from each span a callout points at to
 * the label (or the frame's edge), so the leader lands beside the code instead of crossing it.
 */
export function spanLabels(
  source: CodeSource,
  layout: CodeLayout,
  targeted: ReadonlySet<string>,
): VNode[] {
  const rows = labelledRows(source, layout);
  const labels = [...rows.values()].flatMap((spans) => rowLabel(spans, source, layout));
  const guides = source.spans
    .filter((s) => targeted.has(s.id) && isShown(layout, s.line))
    .flatMap((s) => {
      return guide(s, source, layout, labelStart(rows.get(s.line) ?? [], source, layout));
    });
  return [...guides, ...labels];
}
