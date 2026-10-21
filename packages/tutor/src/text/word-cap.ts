import { TEXT_RULES } from "@aporia/core/generated";

const words = (s: string): string[] => s.split(/\s+/).filter((w) => w !== "");
const SOFT_BREAK = /[,;:—–]$/;
const TERMINAL = /[.!?…]["'”»)\]]*$/;

/** Closes a clause that was cut at a soft break (comma, semicolon...) with a full stop; terminal punctuation stays. */
const closed = (clause: string): string =>
  TERMINAL.test(clause) ? clause : `${clause.replace(SOFT_BREAK, "")}.`;

/** A clause that now opens a sentence starts with a capital; symbols and words with their own casing stay as written. */
const opened = (clause: string): string =>
  clause.replace(
    /^([¿¡"'“«([]*)(\p{Ll}+)(?=[\s,;:.!?…]|$)/u,
    (_m, lead: string, word: string) => `${lead}${word.charAt(0).toUpperCase()}${word.slice(1)}`,
  );

/** Index (exclusive) of the last soft break within the first `max` words, or `max` when the run has none. */
function cutAt(tokens: readonly string[], max: number): number {
  for (let i = max; i > Math.ceil(max / 2); i -= 1)
    if (SOFT_BREAK.test(tokens[i - 1] ?? "")) return i;
  return max;
}

/**
 * Enforces `text.maxWordsPerSentence` (R-07 §5): a longer sentence is split at its last clause break within the limit
 * (hard cut at the limit when it has none). The text is kept, only re-punctuated and re-capitalised; nothing is rewritten
 * or dropped.
 */
export function capWords(sentence: string, max: number = TEXT_RULES.maxWordsPerSentence): string[] {
  const out: string[] = [];
  let rest = words(sentence);
  while (rest.length > max) {
    const at = cutAt(rest, max);
    out.push(closed(rest.slice(0, at).join(" ")));
    rest = rest.slice(at);
  }
  if (rest.length > 0) out.push(rest.join(" "));
  return out.map((piece, i) => (i === 0 ? piece : opened(piece)));
}
