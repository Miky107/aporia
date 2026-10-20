import { exportConst, unionType } from "../emit/literal.js";
import { DEFAULT_LANG, LEXICON_KINDS, SUPPORTED_LANGS, loadLexicons } from "../lexicons/schema.js";
import type { Generator } from "./types.js";

const TYPES = `export interface LexiconGroup {
  readonly tag: string;
  readonly weight: number;
  readonly phrases: readonly string[];
}

export interface LexiconDef {
  readonly id: LexiconId;
  readonly lang: LexiconLang;
  readonly kind: LexiconKind;
  readonly groups: readonly LexiconGroup[];
}
`;

/** kind -> lang -> id, so consumers never build lexicon ids by hand. */
function indexOf(all: ReturnType<typeof loadLexicons>): Record<string, Record<string, string>> {
  return Object.fromEntries(LEXICON_KINDS.map((kind) => [kind, Object.fromEntries(all.filter((l) => l.kind === kind).map((l) => [l.lang, l.id]))]));
}

export const lexiconsGenerator: Generator = {
  file: "lexicons.ts",
  generate: (ctx) => {
    const all = loadLexicons(ctx);
    return [
      `export type LexiconId = ${unionType(all.map((l) => l.id))};`,
      `export type LexiconKind = ${unionType(LEXICON_KINDS)};`,
      `export type LexiconLang = ${unionType(SUPPORTED_LANGS)};\n`,
      "/** Languages every lexicon kind covers; English first. */",
      exportConst("SUPPORTED_LANGS", "readonly LexiconLang[]", SUPPORTED_LANGS),
      "/** Language used when the requested one has no lexicon. */",
      exportConst("DEFAULT_LANG", "LexiconLang", DEFAULT_LANG),
      TYPES,
      "/** Phrase lexicons for guardrails (verdicts, crisis, redirect, answer-leak, hedges, injection). Text is human-reviewed, never generated. */",
      exportConst("LEXICONS", "Readonly<Record<LexiconId, LexiconDef>>", Object.fromEntries(all.map((l) => [l.id, l]))),
      "/** Lexicon id by kind and language (`LEXICON_INDEX.verdicts.en`). */",
      exportConst("LEXICON_INDEX", "Readonly<Record<LexiconKind, Readonly<Record<string, LexiconId>>>>", indexOf(all)),
    ].join("\n");
  },
};
