export interface SplitText {
  /** The narration without its question sentence. */
  readonly body: string;
  /** The last question of the text, when it ends with "?". */
  readonly question: string | undefined;
}

// A period after these words abbreviates rather than ends a sentence ("Fig. 1", "p. ej.", "e.g.").
const ABBREVIATIONS = new Set([
  "fig",
  "figs",
  "ej",
  "p",
  "e.g",
  "i.e",
  "cf",
  "vs",
  "etc",
  "no",
  "núm",
  "dr",
  "sr",
  "sra",
]);
const BOUNDARY = /[.!?…](?=\s)|\n/gu;

function isAbbreviation(before: string, dot: number): boolean {
  if (before[dot] !== ".") return false;
  const word = /[\p{L}.]+$/u.exec(before.slice(0, dot))?.[0] ?? "";
  return ABBREVIATIONS.has(word.toLowerCase()) || /^\p{Lu}$/u.test(word);
}

/**
 * The question sentence starts after the previous sentence boundary, so a lead-in clause
 * ("Si duplicas los rectángulos, ¿…?") stays with its question rather than in the narration.
 * A boundary is a terminator followed by whitespace that is not an abbreviation.
 */
function sentenceStart(before: string): number {
  let start = 0;
  for (const match of before.matchAll(BOUNDARY)) {
    if (!isAbbreviation(before, match.index)) start = match.index + 1;
  }
  return start;
}

/**
 * Splits the last question sentence out of a narration. The server does not send the question as a
 * separate field in the stream, so the question is the sentence that ends with the last "?".
 */
export function splitQuestion(text: string): SplitText {
  const trimmed = text.trim();
  const end = trimmed.lastIndexOf("?");
  if (end < 0) {
    return { body: trimmed, question: undefined };
  }
  const start = sentenceStart(trimmed.slice(0, end));
  const question = trimmed.slice(start, end + 1).trim();
  const body = `${trimmed.slice(0, start)} ${trimmed.slice(end + 1)}`.replace(/\s+/gu, " ").trim();
  return { body, question };
}
