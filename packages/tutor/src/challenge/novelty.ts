/** Novelty of a challenge against what the person already saw: shared word pairs and reused distinctive numbers. */

const NUMBER = /-?\d+(?:[.,]\d+)?/gu;

/** Lowercase, accents folded, split on anything that is not a letter or a digit. */
export function wordsOf(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 0);
}

/** Adjacent word pairs of the words longer than two letters; stop words of any language barely survive this. */
function pairsOf(text: string): Set<string> {
  const words = wordsOf(text).filter((word) => word.length > 2);
  const pairs = new Set<string>();
  for (let i = 1; i < words.length; i += 1) pairs.add(`${words[i - 1] ?? ""} ${words[i] ?? ""}`);
  return pairs;
}

/** Every number written in the text, with a decimal comma read as a point. */
export function numbersIn(text: string): number[] {
  return [...text.matchAll(NUMBER)]
    .map((m) => Number(m[0].replace(",", ".")))
    .filter(Number.isFinite);
}

/** Share of the smaller side's word pairs found in the other text, in [0, 1]. */
export function pairOverlap(a: string, b: string): number {
  const left = pairsOf(a);
  const right = pairsOf(b);
  const smaller = Math.min(left.size, right.size);
  if (smaller === 0) return 0;
  let shared = 0;
  for (const pair of left) if (right.has(pair)) shared += 1;
  return shared / smaller;
}

/** Numbers of at least two digits are distinctive: reusing two of them means reusing the example. */
export function reusedNumbers(problem: string, source: string): number[] {
  const known = new Set(numbersIn(source).filter((n) => Math.abs(n) >= 10));
  return [...new Set(numbersIn(problem).filter((n) => known.has(n)))];
}

export const MAX_PAIR_OVERLAP = 0.35;
export const MAX_REUSED_NUMBERS = 1;

/** Reasons the problem repeats one of the sources; empty when it is new. */
export function noveltyProblems(problem: string, sources: readonly string[]): string[] {
  const reasons = new Set<string>();
  for (const source of sources) {
    if (pairOverlap(problem, source) > MAX_PAIR_OVERLAP) reasons.add("novelty.overlap");
    if (reusedNumbers(problem, source).length > MAX_REUSED_NUMBERS) reasons.add("novelty.numbers");
  }
  return [...reasons];
}
