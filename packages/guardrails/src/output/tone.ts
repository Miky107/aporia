// OUT-10 tone: no verdict language, bounded length, one question at a time.
import type { GuardrailsConfig } from "../config/schema.js";
import { verdictLexicon, VERDICT_TAG } from "../lexicons/style.js";
import { resolveLang } from "../lexicons/source.js";
import { defineGuard } from "../define.js";
import { compileLexicon, scoreByTag, type CompiledLexicon } from "../match/lexicon.js";
import { normalizeForMatch } from "../match/normalize.js";
import { flag, pass } from "../results.js";
import { sample } from "../metrics.js";
import type { Guard } from "../types.js";

const compiled = new Map<string, CompiledLexicon>();

/** Verdict automaton for a turn language, compiled once per language ("*" = every language when the language is unknown). */
export function compileVerdictLexicon(lang?: string): CompiledLexicon {
  const key = lang === undefined ? "*" : resolveLang(lang);
  let lex = compiled.get(key);
  if (lex === undefined) {
    lex = compileLexicon(verdictLexicon(lang));
    compiled.set(key, lex);
  }
  return lex;
}

export const verdictGuard = (): Guard<string> =>
  defineGuard("OUT-10", (text, ctx) => {
    const hits = scoreByTag(compileVerdictLexicon(ctx.lang), normalizeForMatch(text).text).get(VERDICT_TAG)?.hits ?? 0;
    return hits === 0 ? pass(text) : flag(text, { reasons: ["verdict_language"], fallback: "repair", metrics: [sample("verdict_lexicon_hits", hits)] });
  });

export const lengthGuard = (cfg: GuardrailsConfig): Guard<string> =>
  defineGuard("OUT-10.length", (text) =>
    text.length <= cfg.tone.maxChars ? pass(text) : flag(text, { reasons: ["too_long"], fallback: "repair" }));

export function countChar(text: string, ch: string): number {
  let n = 0;
  for (let i = text.indexOf(ch); i >= 0; i = text.indexOf(ch, i + 1)) n++;
  return n;
}

export const questionsGuard = (cfg: GuardrailsConfig): Guard<string> =>
  defineGuard("OUT-10.questions", (text) =>
    countChar(text, "?") <= cfg.tone.maxQuestions ? pass(text) : flag(text, { reasons: ["too_many_questions"], fallback: "repair" }));
