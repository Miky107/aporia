import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { countQuestions, endsInOneQuestion, gradeOneQuestion, ONE_QUESTION_RULE } from "./one-question";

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
    const result = gradeOneQuestion(undefined, { spec: { tour: [{ say: "No." }], question: { text: "Yes?" } } });
    expect(result.score).toBe(0.5);
  });

  it("counts question marks and agrees with endsInOneQuestion", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        expect(endsInOneQuestion(text)).toBe(countQuestions(text.trim()) === 1 && text.trim().endsWith("?"));
      }),
    );
    fc.assert(fc.property(fc.stringMatching(/^[a-z ]{1,30}$/u), (body) => endsInOneQuestion(`${body}?`)));
  });
});
