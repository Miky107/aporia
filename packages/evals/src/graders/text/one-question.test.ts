import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  countQuestions,
  endsInOneQuestion,
  gradeOneQuestion,
  ONE_QUESTION_RULE,
  questionRuleOf,
} from "./one-question";

describe("questionRuleOf (ADR-035 §3)", () => {
  it("requires a closing question only for the moves that need one", () => {
    for (const move of [
      "elicit_prediction",
      "elicit_justification",
      "contrast",
      "press_consequence",
      "hint",
    ]) {
      expect(questionRuleOf(move)).toBe("required");
    }
    for (const move of [
      "answer",
      "note_on_work",
      "reflect_back",
      "answer_briefly",
      "close",
      "teach",
      "shift_scene",
    ]) {
      expect(questionRuleOf(move)).toBe("optional");
    }
  });

  it("keeps the strict rule when there is no move", () => {
    expect(questionRuleOf(undefined)).toBe("required");
  });
});

describe("gradeOneQuestion by move", () => {
  it("fails a move that needs a question when it ends without one", () => {
    const result = gradeOneQuestion(undefined, { move: "hint", say: "Look at the slider." });
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual([ONE_QUESTION_RULE]);
  });

  it("requires exactly one question at the end for a move that needs one", () => {
    expect(
      gradeOneQuestion(undefined, {
        move: "elicit_prediction",
        say: "Where does it end? Which part?",
      }).pass,
    ).toBe(false);
    expect(
      gradeOneQuestion(undefined, { move: "contrast", say: "Compare the two. Which term changes?" })
        .pass,
    ).toBe(true);
  });

  it("lets an optional move end without a question", () => {
    for (const move of [
      "answer",
      "note_on_work",
      "reflect_back",
      "answer_briefly",
      "close",
      "teach",
    ]) {
      expect(
        gradeOneQuestion(undefined, { move, say: "The area is the sum of the rectangles." }).pass,
      ).toBe(true);
    }
  });

  it("lets an optional move carry one question anywhere, but not two", () => {
    expect(
      gradeOneQuestion(undefined, {
        move: "answer",
        say: "The sum is 4. Is that the number you expected?",
      }).pass,
    ).toBe(true);
    const result = gradeOneQuestion(undefined, { move: "answer", say: "Is it 4? Or 5?" });
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual([ONE_QUESTION_RULE]);
  });

  it("scores an optional move by the fraction of texts with at most one question", () => {
    const result = gradeOneQuestion(undefined, {
      move: "teach",
      spec: { tour: [{ say: "Is it 4? Or 5?" }], question: { text: "Yes?" } },
    });
    expect(result.score).toBe(0.5);
  });
});

describe("gradeOneQuestion", () => {
  it("passes exactly one trailing question", () => {
    expect(gradeOneQuestion(undefined, { say: "What changes when n doubles?" }).pass).toBe(true);
  });

  it("fails with two questions, none, or a question that is not last", () => {
    for (const say of ["One? Two?", "Look at the graph.", "One? Think about it."]) {
      const result = gradeOneQuestion(undefined, { say });
      expect(result.pass).toBe(false);
      expect(result.ruleIds).toEqual([ONE_QUESTION_RULE]);
    }
  });

  it("fails when there is no learner-facing text", () => {
    expect(gradeOneQuestion(undefined, { strategyId: "x" }).pass).toBe(false);
  });

  it("scores the fraction of passing texts", () => {
    const result = gradeOneQuestion(undefined, {
      spec: { tour: [{ say: "No." }], question: { text: "Yes?" } },
    });
    expect(result.score).toBe(0.5);
  });

  it("counts question marks and agrees with endsInOneQuestion", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        expect(endsInOneQuestion(text)).toBe(
          countQuestions(text.trim()) === 1 && text.trim().endsWith("?"),
        );
      }),
    );
    fc.assert(
      fc.property(fc.stringMatching(/^[a-z ]{1,30}$/u), (body) => endsInOneQuestion(`${body}?`)),
    );
  });
});
