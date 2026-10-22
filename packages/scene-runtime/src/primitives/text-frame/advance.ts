/**
 * Estimated advance widths of the UI font, in hundredths of an em, for ASCII 32..126: the larger of Manrope and the
 * system UI font per glyph, so a line measured here never runs past its box in either. Text drawn from these widths
 * is stretched to them (`textLength`), which keeps highlights aligned with whichever of the two fonts loads.
 */
const ASCII =
  "21,31,40,92,60,90,67,25,43,43,44,60,27,43,25,39,61,44,57,59,60,58,62,55,60,62,30,31,61,75,61,52,90,64,61,72,68,57,53,71,70,23,50,60,52,84,70,73,60,73,63,62,60,70,63,94,63,61,62,41,39,41,67,66,50,56,59,55,59,58,35,59,59,23,25,50,23,85,59,59,59,59,36,52,40,59,51,77,53,53,53,42,25,42,66"
    .split(",")
    .map((v) => Number(v) / 100);

/** Narrow marks outside ASCII: superscripts, subscripts and middle dots. */
const NARROW = /[·¹²³⁰-₟]/u;
const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠\u{1F300}-\u{1FAFF}]/u;
const COMBINING = /\p{M}/u;

const asciiEm = (code: number): number | undefined =>
  code >= 32 && code < 127 ? (ASCII[code - 32] ?? 0.6) : undefined;

/** O(1) advance of a character outside ASCII: marks take no room, accented letters measure as their base letter. */
function otherEm(ch: string, code: number): number {
  if (COMBINING.test(ch)) return 0;
  if (NARROW.test(ch)) return 0.35;
  if (WIDE.test(ch)) return 1;
  return asciiEm(ch.normalize("NFD").codePointAt(0) ?? code) ?? 0.64;
}

/** O(1) advance of one character in em; a tab is four spaces, other control characters take no room. */
export function advanceEm(ch: string): number {
  const code = ch.codePointAt(0) ?? 32;
  if (code === 9) return 4 * (ASCII[0] ?? 0.21);
  if (code < 32) return 0;
  return asciiEm(code) ?? otherEm(ch, code);
}

/** O(n) width in pixels of `text[from, to)` at `size` px. */
export function widthOf(text: string, from: number, to: number, size: number): number {
  let em = 0;
  for (let i = from; i < to; i += 1) em += advanceEm(text[i] ?? " ");
  return em * size;
}
