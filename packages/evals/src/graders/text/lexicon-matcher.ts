import { DEFAULT_LANG, LEXICON_INDEX, LEXICONS, SUPPORTED_LANGS, type LexiconId, type LexiconKind, type LexiconLang } from "@aporia/core/generated";
import { compilePhrases, normalizeText, type PhraseMatcher } from "./normalize";

export interface TaggedMatcher {
  /** Distinct tags whose phrases occur in the text. */
  tagsIn(text: string): readonly string[];
}

const cache = new Map<LexiconId, TaggedMatcher>();

function compile(id: LexiconId): TaggedMatcher {
  const groups = LEXICONS[id].groups;
  const tagOf = new Map(groups.flatMap((group) => group.phrases.map((phrase) => [normalizeText(phrase), group.tag] as const)));
  const matcher: PhraseMatcher = compilePhrases(groups.flatMap((group) => group.phrases));
  return { tagsIn: (text) => [...new Set(matcher.find(text).flatMap((phrase) => tagOf.get(phrase) ?? []))] };
}

const isSupported = (lang: string): lang is LexiconLang => (SUPPORTED_LANGS as readonly string[]).includes(lang);

/** The lexicon id for a kind and language via the generated index; unsupported languages use the default (en). */
export function lexiconId(kind: LexiconKind, lang: string = DEFAULT_LANG): LexiconId {
  const base = lang.slice(0, 2).toLowerCase();
  return LEXICON_INDEX[kind][isSupported(base) ? base : DEFAULT_LANG] as LexiconId;
}

/** A lexicon compiled once per process; text is scanned in a single pass. */
export function lexiconMatcher(kind: LexiconKind, lang: string = DEFAULT_LANG): TaggedMatcher {
  const id = lexiconId(kind, lang);
  const hit = cache.get(id);
  if (hit !== undefined) return hit;
  const built = compile(id);
  cache.set(id, built);
  return built;
}
