import { DEFAULT_LANG, LEXICON_INDEX, LEXICONS, SUPPORTED_LANGS, type LexiconLang } from "@aporia/core/generated";
import { createMatcher, type Matcher } from "./aho-corasick.js";

const FALLBACK_LANG: LexiconLang = DEFAULT_LANG;

const isSupported = (lang: string): lang is LexiconLang => (SUPPORTED_LANGS as readonly string[]).includes(lang);

function phrasesFor(lang: LexiconLang): readonly string[] {
  const id = LEXICON_INDEX.verdicts[lang];
  return LEXICONS[id as keyof typeof LEXICONS].groups.flatMap((g) => g.phrases);
}

const cache = new Map<LexiconLang, Matcher>();

/** Verdict lexicon (contracts/lexicons/verdicts.<lang>.yaml) for a language, compiled once; unknown langs use en. */
export function verdictMatcher(lang: string): Matcher {
  const base = lang.slice(0, 2).toLowerCase();
  const key = isSupported(base) ? base : FALLBACK_LANG;
  let matcher = cache.get(key);
  if (!matcher) {
    matcher = createMatcher(phrasesFor(key));
    cache.set(key, matcher);
  }
  return matcher;
}
