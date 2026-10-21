// Cuts a growing tutor reply into sentences for the voice machine, which speaks one sentence at a time.
// Pure: given the whole text so far and how much was already handed over, it returns the new complete
// sentences and the new offset. A sentence is complete once its end mark is followed by whitespace, so a
// decimal point or an abbreviation mid-stream is not cut; `final` flushes the unterminated rest.

const SENTENCE_END = /[.!?…]+["')\]]*\s+|\n+/gu;

export interface SentenceBatch {
  readonly sentences: readonly string[];
  /** Offset into the text up to which sentences were handed over. */
  readonly next: number;
}

export function takeSentences(text: string, from: number, final: boolean): SentenceBatch {
  const sentences: string[] = [];
  let cursor = from;
  const rest = text.slice(from);
  for (const match of rest.matchAll(SENTENCE_END)) {
    const end = from + match.index + match[0].length;
    const sentence = text.slice(cursor, end).trim();
    if (sentence !== "") sentences.push(sentence);
    cursor = end;
  }
  if (final) {
    const tail = text.slice(cursor).trim();
    if (tail !== "") sentences.push(tail);
    cursor = text.length;
  }
  return { sentences, next: cursor };
}
