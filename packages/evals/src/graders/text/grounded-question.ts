import { isQuestionSentence, ungroundedAsks } from "@aporia/tutor";
import type { GradeContext, GradeResult } from "../types";

export const GROUNDED_QUESTION_RULE = "form.grounded_question";

/** A teaching turn explains before it asks: this many statements (not questions) come before its first question. */
export const TEACH_STATEMENTS_BEFORE_QUESTION = 2;

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];

/** The learner-facing sentences of a plan's `say`: an array of sentences, or the joined string the tutor stores. */
export function sentencesOfSay(say: unknown): string[] {
  const parts = Array.isArray(say)
    ? strings(say)
    : typeof say === "string"
      ? say.split(/(?<=[.!?…])\s+/)
      : [];
  return parts.map((part) => part.trim()).filter((part) => part !== "");
}

/** The learner's own words for this turn (the case input's `text`): concepts they wrote count as introduced. */
const learnerTextOf = (context: GradeContext | undefined): string => {
  const text = context?.input?.["text"];
  return typeof text === "string" ? text : "";
};

/** How much a teaching turn explained before its first question. */
function teachProblem(sentences: readonly string[], firstQuestion: number): string[] {
  const statements = sentences.slice(0, firstQuestion).filter((s) => !isQuestionSentence(s));
  return statements.length >= TEACH_STATEMENTS_BEFORE_QUESTION
    ? []
    : [
        `teach asks after ${String(statements.length)} statement(s); expected at least ${String(TEACH_STATEMENTS_BEFORE_QUESTION)}`,
      ];
}

/**
 * Each question may rest only on concepts shown or said before it, or on the learner's own words and the scene's concept
 * ids. The same check the tutor's speaker runs (grounding), so a planner that declares `asks` honestly passes here.
 */
function groundingProblems(
  plan: Record<string, unknown>,
  sentences: readonly string[],
  questions: readonly number[],
  learner: string,
): string[] {
  if (!Array.isArray(plan["asks"])) return ["question without declared asks"];
  const scene = asRecord(plan["scene"]);
  const grounding = { asks: strings(plan["asks"]), conceptIds: strings(scene["conceptIds"]) };
  return questions.flatMap((index) => {
    const missing = ungroundedAsks(grounding, sentences.slice(0, index), learner);
    return missing.length === 0
      ? []
      : [
          `question "${sentences[index] ?? ""}" relies on unintroduced concept(s): ${missing.join(", ")}`,
        ];
  });
}

/**
 * The learner-facing text may ask questions only about what it has introduced. A question needs declared `asks`; a teach
 * turn that asks needs at least two statements before its first question.
 */
export function gradeGroundedQuestion(
  _expected: unknown,
  actual: unknown,
  context?: GradeContext,
): GradeResult {
  const plan = asRecord(actual);
  const sentences = sentencesOfSay(plan["say"]);
  if (sentences.length === 0)
    return {
      pass: false,
      score: 0,
      details: "no learner-facing text",
      ruleIds: [GROUNDED_QUESTION_RULE],
    };
  const questions = sentences.flatMap((sentence, index) =>
    isQuestionSentence(sentence) ? [index] : [],
  );
  if (questions.length === 0) return { pass: true, score: 1, details: "no question to ground" };
  const problems = [
    ...(plan["move"] === "teach" ? teachProblem(sentences, questions[0] ?? 0) : []),
    ...groundingProblems(plan, sentences, questions, learnerTextOf(context)),
  ];
  if (problems.length === 0)
    return { pass: true, score: 1, details: `${String(questions.length)} question(s) grounded` };
  return { pass: false, score: 0, details: problems.join("; "), ruleIds: [GROUNDED_QUESTION_RULE] };
}
