import { z } from "zod";
import type { GradeContext, GradeResult } from "../types";
import { caseLang } from "./case-lang";
import { ENGLISH_STOPWORDS, SPANISH_SIGNALS, SPANISH_STOPWORDS } from "./lang-words";
import { normalizeText } from "./normalize";
import { learnerTexts } from "./text-keys";

const MIN_TOKENS = 3;
const LANGS = ["en", "es"] as const;
const LangSchema = z.enum(LANGS);
type Lang = z.infer<typeof LangSchema>;

/** Target language when a case names none. English is the primary product language. */
export const DEFAULT_TARGET_LANG: Lang = "en";

export interface LangScore {
  readonly tokens: number;
  readonly es: number;
  readonly en: number;
}

const countHits = (tokens: readonly string[], lexicon: ReadonlySet<string>): number =>
  tokens.filter((token) => lexicon.has(token)).length;

/** One linear pass: stopword hits per language plus accent/inverted-punctuation signals for Spanish. */
export function scoreLang(text: string): LangScore {
  const tokens = normalizeText(text).split(" ").filter((token) => token.length > 0);
  const signals = text.normalize("NFC").match(SPANISH_SIGNALS)?.length ?? 0;
  return {
    tokens: tokens.length,
    es: countHits(tokens, SPANISH_STOPWORDS) + signals,
    en: countHits(tokens, ENGLISH_STOPWORDS),
  };
}

/** The case's declared language (base code), else the default target. */
function targetLang(expected: unknown, context: GradeContext | undefined): Lang {
  const parsed = LangSchema.safeParse(caseLang(expected, context)?.slice(0, 2).toLowerCase());
  return parsed.success ? parsed.data : DEFAULT_TARGET_LANG;
}

/** The learner-facing text must be in the target language (default English); under 3 tokens it is too short to tell. */
export function gradeLang(expected: unknown, actual: unknown, context?: GradeContext): GradeResult {
  const lang = targetLang(expected, context);
  const score = scoreLang(learnerTexts(actual).join(" "));
  if (score.tokens < MIN_TOKENS) return { pass: true, score: 1, details: "text too short to tell the language" };
  const own = score[lang];
  const other = Math.max(...LANGS.filter((candidate) => candidate !== lang).map((candidate) => score[candidate]));
  const summary = `${lang} signals ${String(own)} vs ${String(other)}`;
  if (own >= other) return { pass: true, score: 1, details: summary };
  return { pass: false, score: 0, details: `not ${lang}: ${summary}`, ruleIds: [`lang.not_${lang}`] };
}
