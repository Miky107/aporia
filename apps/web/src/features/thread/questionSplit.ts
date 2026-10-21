export interface SplitText {
  /** The narration without its question sentence. */
  readonly body: string;
  /** The last question of the text, when it ends with "?". */
  readonly question: string | undefined;
}

/**
 * The question sentence starts after the previous sentence boundary, so a lead-in clause
 * ("Si duplicas los rectángulos, ¿…?") stays with its question rather than in the narration.
 */
function sentenceStart(before: string): number {
  const boundary = Math.max(
    before.lastIndexOf("."),
    before.lastIndexOf("!"),
    before.lastIndexOf("?"),
    before.lastIndexOf("…"),
    before.lastIndexOf("\n"),
  );
  return boundary + 1;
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
