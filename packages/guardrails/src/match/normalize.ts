// Text normalization for lexical matching: NFKD, lowercase, strip diacritics and zero-width, fold homoglyphs,
// collapse every non-alphanumeric run to one space. Single loop over the string, O(n).
import { HOMOGLYPHS, isCombining, isInvisible } from "./homoglyphs.js";

const SPACE = 0x20;
const LETTER_OR_DIGIT = /^[\p{L}\p{N}]$/u;
const FLUSH = 8192;

export interface NormalizeStats {
  /** Count of '<' and '>' seen in the raw text (markup / delimiter-escape signal). */
  angles: number;
}

export interface Normalizer {
  push(chunk: string): string;
  readonly stats: NormalizeStats;
}

function isAscii(c: number): boolean {
  return (c >= 0x61 && c <= 0x7a) || (c >= 0x30 && c <= 0x39);
}

/** Maps a code unit to its normalized form, 0 = drop, SPACE = separator. */
function classify(c: number): number {
  if (c < 0x80) return isAscii(c) ? c : SPACE;
  if (isCombining(c) || isInvisible(c)) return 0;
  const folded = HOMOGLYPHS.get(c);
  if (folded !== undefined) return folded;
  return LETTER_OR_DIGIT.test(String.fromCharCode(c)) ? c : SPACE;
}

function decode(buf: Uint16Array, length: number): string {
  let out = "";
  for (let i = 0; i < length; i += FLUSH) {
    out += String.fromCharCode(...buf.subarray(i, Math.min(i + FLUSH, length)));
  }
  return out;
}

/** Stateful so streamed chunks collapse separators across chunk boundaries. Starts as if after a separator. */
export function createNormalizer(): Normalizer {
  let lastSpace = true;
  const stats: NormalizeStats = { angles: 0 };
  return {
    stats,
    push(chunk) {
      const src = chunk.normalize("NFKD").toLowerCase();
      const buf = new Uint16Array(src.length);
      let n = 0;
      for (let i = 0; i < src.length; i++) {
        const raw = src.charCodeAt(i);
        if (raw === 0x3c || raw === 0x3e) stats.angles++;
        const c = classify(raw);
        if (c === 0 || (c === SPACE && lastSpace)) continue;
        lastSpace = c === SPACE;
        buf[n++] = c;
      }
      return decode(buf, n);
    },
  };
}

/** Normalizes a full text; result is framed by exactly one leading and one trailing space (word-boundary frame). */
export function normalizeForMatch(text: string): { readonly text: string; readonly stats: NormalizeStats } {
  const n = createNormalizer();
  const body = n.push(text);
  return { text: ` ${body}${body.endsWith(" ") ? "" : " "}`, stats: n.stats };
}
