const COMBINING_MARKS = /\p{M}+/gu;
const NON_WORD = /[^\p{L}\p{N}]+/gu;

/** NFC -> NFD with accents stripped -> lowercase -> every non letter/digit run becomes one space. */
export function normalizeText(text: string): string {
  return text.normalize("NFD").replace(COMBINING_MARKS, "").toLowerCase().replace(NON_WORD, " ").trim();
}

export interface PhraseMatcher {
  /** Distinct normalized phrases found as whole words in the text; one linear regex scan. */
  find(text: string): readonly string[];
  readonly size: number;
}

const NEVER = /$^/u;

/** Compiles phrases once into a single alternation matched on word boundaries of normalized text. */
export function compilePhrases(phrases: readonly string[]): PhraseMatcher {
  const normalized = [...new Set(phrases.map(normalizeText).filter((phrase) => phrase.length > 0))];
  const alternation = normalized.sort((a, b) => b.length - a.length).join("|");
  const pattern = normalized.length === 0 ? NEVER : new RegExp(`(?<=^| )(?:${alternation})(?= |$)`, "gu");
  return {
    size: normalized.length,
    find: (text) => (normalized.length === 0 ? [] : [...new Set(normalizeText(text).match(pattern) ?? [])]),
  };
}
