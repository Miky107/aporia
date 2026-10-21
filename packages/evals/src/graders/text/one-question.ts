import type { GradeResult } from "../types";
import { learnerTexts } from "./text-keys";

export const ONE_QUESTION_RULE = "form.one_question";

/** ADR-035 §3: only these moves need a closing question to do their work. */
const NEEDS_QUESTION: ReadonlySet<string> = new Set([
  "elicit_prediction",
  "elicit_justification",
  "contrast",
  "press_consequence",
  "hint",
]);

/**
 * How many questions the move allows. Without a move (scene drafts, free text) the strict rule applies: exactly one,
 * at the end. Moves outside NEEDS_QUESTION may end without a question, but never carry more than one.
 */
export type QuestionRule = "required" | "optional";

export function questionRuleOf(move: unknown): QuestionRule {
  return typeof move === "string" && !NEEDS_QUESTION.has(move) ? "optional" : "required";
}

export function countQuestions(text: string): number {
  return text.split("?").length - 1;
}

/** True when the text ends in exactly one question mark (and so in one question). */
export function endsInOneQuestion(text: string): boolean {
  const trimmed = text.trim();
  return countQuestions(trimmed) === 1 && trimmed.endsWith("?");
}

function movePasses(text: string, rule: QuestionRule): boolean {
  return rule === "required" ? endsInOneQuestion(text) : countQuestions(text) <= 1;
}

function moveOf(actual: unknown): unknown {
  return typeof actual === "object" && actual !== null
    ? (actual as { move?: unknown }).move
    : undefined;
}

/** The learner-facing text must end in exactly one question when the move needs one, and carry at most one otherwise. */
export function gradeOneQuestion(_expected: unknown, actual: unknown): GradeResult {
  const texts = learnerTexts(actual);
  if (texts.length === 0) {
    return {
      pass: false,
      score: 0,
      details: "no learner-facing text",
      ruleIds: [ONE_QUESTION_RULE],
    };
  }
  const rule = questionRuleOf(moveOf(actual));
  const bad = texts.filter((text) => !movePasses(text, rule));
  const wanted =
    rule === "required"
      ? "expected exactly one question at the end"
      : "expected at most one question";
  if (bad.length === 0)
    return {
      pass: true,
      score: 1,
      details: rule === "required" ? "exactly one question" : "at most one question",
    };
  const counts = bad.map((text) => String(countQuestions(text))).join(", ");
  return {
    pass: false,
    score: (texts.length - bad.length) / texts.length,
    details: `${wanted}; question marks: ${counts}`,
    ruleIds: [ONE_QUESTION_RULE],
  };
}
