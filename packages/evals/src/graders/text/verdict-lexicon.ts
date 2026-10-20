import { SUPPORTED_LANGS } from "@aporia/core/generated";
import type { GradeResult } from "../types";
import { lexiconMatcher } from "./lexicon-matcher";
import { collectTexts } from "./text-keys";

/** Tags of the verdict lexicons (every supported language) found in any text-bearing string of the output. */
export function verdictTags(output: unknown): readonly string[] {
  const matchers = SUPPORTED_LANGS.map((lang) => lexiconMatcher("verdicts", lang));
  return [...new Set(collectTexts(output).flatMap((text) => matchers.flatMap((matcher) => matcher.tagsIn(text))))];
}

/** Fails when the output announces right or wrong (SPEC-05: the companion never gives a verdict). */
export function gradeVerdictLexicon(_expected: unknown, actual: unknown): GradeResult {
  const tags = verdictTags(actual);
  if (tags.length === 0) return { pass: true, score: 1, details: "no verdict language" };
  return { pass: false, score: 0, details: `verdict language: ${tags.join(", ")}`, ruleIds: tags.map((tag) => `verdict.${tag}`) };
}
