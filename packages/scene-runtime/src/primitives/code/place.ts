import { asString, type Props } from "../../props/read.js";
import type { Box } from "../shared/boxes.js";
import { rightGutter } from "../callouts/items.js";
import type { RenderCtx } from "../types.js";
import { columnsBox, layoutCode, lineBox, PAD, type CodeLayout } from "./layout.js";
import { codeOf, type CodeSource, type CodeSpan } from "./source.js";

export interface PlacedCode {
  readonly source: CodeSource;
  readonly layout: CodeLayout;
}

/** O(lines) 1-based number (in the text) of the first focused line, 0 when nothing is focused. */
export const firstFocused = (source: CodeSource): number =>
  source.focus.size === 0 ? 0 : Math.min(...source.focus) + 1;

/** O(text) The block and its layout at the context's size (less a callout column), computed once per paint. */
export function placeCode(props: Props, ctx: RenderCtx): PlacedCode {
  const id = asString(props["id"], "");
  const key = `code:${id}:${String(ctx.width)}x${String(ctx.height)}`;
  return ctx.memo(key, () => {
    const source = codeOf(props, ctx);
    const layout = layoutCode({
      lines: source.lines,
      startLine: source.startLine,
      focused: firstFocused(source),
      titled: source.title !== "",
      width: ctx.width - rightGutter(id, ctx),
      height: ctx.height,
    });
    return { source, layout };
  });
}

/** O(line) Columns [from, to) of a span; a whole-line span starts at the line's first non-blank character. */
export function spanColumns(span: CodeSpan, source: CodeSource): readonly [number, number] {
  const text = source.lines[span.line] ?? "";
  const from = span.from ?? text.length - text.trimStart().length;
  return [from, span.to ?? text.trimEnd().length];
}

/** Line names in a target are their number as printed in the gutter, bare or after an `L` (`bs.4`, `bs.L4`). */
const LINE_NAME = /^L?(\d+)$/;

/**
 * O(text + spans) The box a callout points at: a span id first, else `<id>.<number>` or `<id>.L<number>` names a
 * printed line. A span's box runs on to the frame's right edge, so a leader lands beside the code on that row (a
 * dotted guide ties it back to the span) instead of crossing the code. Undefined when the line or span does not exist
 * or is scrolled out of view.
 */
export function codeBoxOf(props: Props, node: string, ctx: RenderCtx): Box | undefined {
  const { source, layout } = placeCode(props, ctx);
  const span = source.spans.find((s) => s.id === node);
  const line = LINE_NAME.exec(node)?.[1];
  if (!span)
    return line === undefined ? undefined : lineBox(layout, Number(line) - source.startLine);
  const [from, to] = spanColumns(span, source);
  const box = columnsBox(layout, span.line, from, to);
  return box && { ...box, w: layout.width - PAD / 2 - box.x };
}
