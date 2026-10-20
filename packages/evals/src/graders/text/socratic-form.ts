import { foldChecks } from "../checks";
import type { GradeResult } from "../types";
import { gradeOneQuestion } from "./one-question";
import { gradeVerdictLexicon } from "./verdict-lexicon";

/** Socratic form: one question at the end and no verdict language. */
export function gradeSocraticForm(expected: unknown, actual: unknown): GradeResult {
  const parts = [
    { label: "one-question", result: gradeOneQuestion(expected, actual) },
    { label: "verdict-lexicon", result: gradeVerdictLexicon(expected, actual) },
  ];
  const folded = foldChecks(parts.map(({ label, result }) => ({ ok: result.pass, label: `${label} (${result.details})` })));
  const ruleIds = parts.flatMap(({ result }) => result.ruleIds ?? []);
  return ruleIds.length === 0 ? folded : { ...folded, ruleIds };
}
