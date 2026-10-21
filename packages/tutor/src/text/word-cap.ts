import { TEXT_RULES } from "@aporia/core/generated";

const words = (s: string): string[] => s.split(/\s+/).filter((w) => w !== "");

/**
 * True when a sentence is longer than `text.maxWordsPerSentence` (R-07 §5). This only reports: the sentence is released
 * exactly as written. The earlier version split an over-long sentence at a clause break or a hard cut and re-punctuated
 * the pieces, which broke sentences in the middle ("...de un dialecto a. Otro.").
 */
export function exceedsWordCap(
  sentence: string,
  max: number = TEXT_RULES.maxWordsPerSentence,
): boolean {
  return words(sentence).length > max;
}
