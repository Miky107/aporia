const SENTENCE_END = /[.!?…]["')\]]?$/u;
/** A letter, or an opening Spanish mark that starts a new sentence. */
const STARTS_A_SENTENCE = /^[\p{L}¿¡]/u;

/**
 * The tutor streams one closed sentence per delta with no trailing whitespace. A sentence that follows a finished one
 * gets a separating space when it starts with a letter or an opening ¿/¡; digits, punctuation and mid-sentence chunks
 * are joined as is.
 */
export function joinDelta(previous: string, text: string): string {
  const needsSpace = SENTENCE_END.test(previous) && STARTS_A_SENTENCE.test(text);
  return needsSpace ? `${previous} ${text}` : previous + text;
}
