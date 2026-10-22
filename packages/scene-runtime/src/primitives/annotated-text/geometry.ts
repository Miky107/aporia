import { widthOf } from "../text-frame/advance.js";
import {
  lineTop,
  lineVisible,
  TEXT_SIZE,
  type TextLayout,
  type Token,
} from "../text-frame/layout.js";
import type { Span } from "./spans.js";

export interface Rect {
  readonly line: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A highlight hugs the glyphs of its line: from just above the capitals to just under the descenders. */
const BOX_TOP = 2;
const BOX_H = 19;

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

/** O(k) pixel extent of the part of a token inside the span. */
function extentOf(text: string, token: Token, span: Span): [number, number] {
  const from = Math.max(span.start, token.start);
  const to = Math.min(span.end, token.end);
  const x1 = token.x + widthOf(text, token.start, from, TEXT_SIZE);
  return [x1, x1 + widthOf(text, from, to, TEXT_SIZE)];
}

/** O(log n + k) one tight rectangle per visible line the span covers (k = tokens touched). */
export function spanRects(
  span: Span,
  target: { text: string; layout: TextLayout },
  width: number,
  height: number,
): Rect[] {
  const { text, layout } = target;
  const extents = new Map<number, [number, number]>();
  for (let i = firstTokenAfter(layout.tokens, span.start); i < layout.tokens.length; i += 1) {
    const token = layout.tokens[i];
    if (!token || token.start >= span.end) break;
    const [x1, x2] = extentOf(text, token, span);
    const known = extents.get(token.line);
    extents.set(token.line, known ? [Math.min(known[0], x1), Math.max(known[1], x2)] : [x1, x2]);
  }
  return [...extents]
    .filter(([line]) => lineVisible(line, height))
    .map(([line, [x1, x2]]) => {
      const x = clampX(x1 - 1.5, width);
      return { line, x, y: lineTop(line) + BOX_TOP, w: clampX(x2 + 1.5, width) - x, h: BOX_H };
    });
}
