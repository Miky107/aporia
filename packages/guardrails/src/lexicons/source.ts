// Single source of phrase lists: the generated LEXICONS (contracts/lexicons/<kind>.<lang>.yaml), never hardcoded arrays.
import { DEFAULT_LANG, LEXICON_INDEX, LEXICONS, SUPPORTED_LANGS, type LexiconKind, type LexiconLang } from "@aporia/core/generated";
import type { LexiconEntry } from "../match/lexicon.js";

export type { LexiconKind, LexiconLang };

const ALL_LANGS = "*";
const cache = new Map<string, readonly LexiconEntry[]>();

const isSupported = (lang: string): lang is LexiconLang => (SUPPORTED_LANGS as readonly string[]).includes(lang);

/** BCP-47 tag (`es-MX`, `EN`) to a supported base language; anything else falls back to the default (`en`). */
export function resolveLang(lang: string | undefined): LexiconLang {
  const base = lang?.slice(0, 2).toLowerCase() ?? "";
  return isSupported(base) ? base : DEFAULT_LANG;
}

function build(kind: LexiconKind, langs: readonly LexiconLang[]): readonly LexiconEntry[] {
  return langs.flatMap((lang) => {
    const id = LEXICON_INDEX[kind][lang];
    const def = id === undefined ? undefined : LEXICONS[id];
    return (def?.groups ?? []).flatMap((g) => g.phrases.map((phrase) => ({ phrase, tag: g.tag, weight: g.weight })));
  });
}

/**
 * Entries of one lexicon kind. With a `lang` only that language (unsupported falls back to `en`); without one every
 * language is merged, because at input time the learner's language is not certain. Memoized per kind and language.
 */
export function lexiconEntries(kind: LexiconKind, lang?: string): readonly LexiconEntry[] {
  const key = `${kind}:${lang === undefined ? ALL_LANGS : resolveLang(lang)}`;
  let entries = cache.get(key);
  if (entries === undefined) {
    entries = build(kind, lang === undefined ? SUPPORTED_LANGS : [resolveLang(lang)]);
    cache.set(key, entries);
  }
  return entries;
}

/** Distinct tags of a lexicon kind, in first-seen order. */
export const tagsOf = (kind: LexiconKind): readonly string[] => [...new Set(lexiconEntries(kind).map((e) => e.tag))];
