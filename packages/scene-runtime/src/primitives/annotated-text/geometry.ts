import { CHAR_W, LINE_H, lineVisible, PAD, type TextLayout, type Token } from "../text-frame/layout.js";
import type { Span } from "./spans.js";

export interface Rect {
  readonly line: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** O(log n) index of the first token whose end is after `offset` (tokens are ordered by offset). */
function firstTokenAfter(tokens: readonly Token[], offset: number): number {
  let lo = 0;
  let hi = tokens.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((tokens[mid]?.end ?? 0) > offset) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

const clampX = (x: number, width: number): number => Math.min(Math.max(x, 0), width);

function toRect(line: number, extent: readonly [number, number], size: { width: number; height: number }): Rect {
  const { width, height } = size;
  const [x1, x2] = extent;
  const x = clampX(PAD + x1 * CHAR_W, width);
  const y = Math.min(PAD + line * LINE_H, height);
  return { line, x, y, w: clampX(PAD + x2 * CHAR_W, width) - x, h: Math.min(LINE_H, height - y) };
}

/** O(log n + k) one rectangle per visible line the span covers (k = tokens touched). */
export function spanRects(span: Span, layout: TextLayout, width: number, height: number): Rect[] {
  const extents = new Map<number, [number, number]>();
  for (let i = firstTokenAfter(layout.tokens, span.start); i < layout.tokens.length; i += 1) {
    const token = layout.tokens[i];
    if (!token || token.start >= span.end) break;
    const x1 = token.col + Math.max(span.start - token.start, 0);
    const x2 = token.col + Math.min(span.end, token.end) - token.start;
    const known = extents.get(token.line);
    extents.set(token.line, known ? [Math.min(known[0], x1), Math.max(known[1], x2)] : [x1, x2]);
  }
  return [...extents]
    .filter(([line]) => lineVisible(line, height))
    .map(([line, [x1, x2]]) => toRect(line, [x1, x2], { width, height }));
}
