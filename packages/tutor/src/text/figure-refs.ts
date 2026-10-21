import {
  DEFAULT_LANG,
  LEXICON_INDEX,
  LEXICONS,
  SUPPORTED_LANGS,
  type LexiconLang,
} from "@aporia/core/generated";
import { createMatcher, type Matcher } from "./aho-corasick.js";

const isSupported = (lang: string): lang is LexiconLang =>
  (SUPPORTED_LANGS as readonly string[]).includes(lang);

const cache = new Map<LexiconLang, Matcher>();

/** Figure-reference lexicon (contracts/lexicons/figure-refs.<lang>.yaml) for a language, compiled once; unknown langs use en. */
export function figureRefMatcher(lang: string): Matcher {
  const base = lang.slice(0, 2).toLowerCase();
  const key: LexiconLang = isSupported(base) ? base : DEFAULT_LANG;
  let matcher = cache.get(key);
  if (!matcher) {
    const id = LEXICON_INDEX["figure-refs"][key];
    const phrases = id === undefined ? [] : LEXICONS[id].groups.flatMap((g) => g.phrases);
    matcher = createMatcher(phrases);
    cache.set(key, matcher);
  }
  return matcher;
}

/** True when the sentence points at a figure by a phrase of the lexicon ("the strips", "la gráfica", "in front of you"). */
export const referencesFigure = (text: string, lang: string): boolean =>
  figureRefMatcher(lang).first(text) !== undefined;

/**
 * A question that points at a figure. Plan.turn may only ask about a figure that is on screen or created in the same turn
 * (ADR-039 §2); the speaker drops such a question when no figure exists.
 */
export const isFigureQuestion = (text: string, lang: string): boolean =>
  text.includes("?") && referencesFigure(text, lang);
