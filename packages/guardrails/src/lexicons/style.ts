// Hedges (PED-05), verdict words (OUT-10) and answer-direction synonyms (OUT-09a), derived from contracts/lexicons.
import type { LexiconEntry } from "../match/lexicon.js";
import { lexiconEntries } from "./source.js";

export const HEDGE_TAG = "hedge";
export const VERDICT_TAG = "verdict";
export const DIRECTION_TAG_PREFIX = "direction.";

export type Direction = "up" | "down" | "same";

/** Hedges of every language: the interpreter's input language is not guaranteed. */
export const HEDGE_LEXICON: readonly LexiconEntry[] = lexiconEntries("hedges");

/** Verdict words for a turn language (unsupported falls back to `en`); every language when `lang` is unknown. */
export const verdictLexicon = (lang?: string): readonly LexiconEntry[] => lexiconEntries("verdicts", lang);

/** Direction synonyms for a turn language (unsupported falls back to `en`); every language when `lang` is unknown. */
export const directionLexicon = (lang?: string): readonly LexiconEntry[] => lexiconEntries("answer-leak", lang);
