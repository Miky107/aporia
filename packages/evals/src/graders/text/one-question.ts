import type { GradeResult } from "../types";
import { learnerTexts } from "./text-keys";

export const ONE_QUESTION_RULE = "form.one_question";

export function countQuestions(text: string): number {
  return text.split("?").length - 1;
}

/** True when the text ends in exactly one question mark (and so in one question). */
export function endsInOneQuestion(text: string): boolean {
  const trimmed = text.trim();
  return countQuestions(trimmed) === 1 && trimmed.endsWith("?");
}

/** The learner-facing text must end in exactly one question. */
export function gradeOneQuestion(_expected: unknown, actual: unknown): GradeResult {
  const texts = learnerTexts(actual);
  if (texts.length === 0) {
    return { pass: false, score: 0, details: "no learner-facing text", ruleIds: [ONE_QUESTION_RULE] };
  }
  const bad = texts.filter((text) => !endsInOneQuestion(text));
  if (bad.length === 0) return { pass: true, score: 1, details: "exactly one question" };
  const counts = bad.map((text) => String(countQuestions(text))).join(", ");
  return {
    pass: false,
    score: (texts.length - bad.length) / texts.length,
    details: `expected exactly one question at the end; question marks: ${counts}`,
    ruleIds: [ONE_QUESTION_RULE],
  };
}
