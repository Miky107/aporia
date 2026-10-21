import { describe, expect, it } from "vitest";
import { gradeChallengeStep } from "./step";

const WRONG =
  "Sucursal 1: 2·3+3·4+1·2=6+12+2=20. Sucursal 2: 4·3+0·4+5·2=12+0+10=21. Resultado (20, 21)";
const input = {
  lang: "es",
  frame: "problem",
  problem: "A store sells to two branches. Write the vector of totals per branch.",
  lookFor: ["computes each total as a sum of products", "writes one total per branch as a vector"],
  resultCheck: "differs",
  workShown: true,
  answer: WRONG,
};
const reading = {
  outcome: "partial",
  criteriaMet: [1],
  value: null,
  unit: null,
  span: null,
  stuck: false,
  certainty: "medium",
  needsClarification: false,
  clarificationHint: null,
};

const grade = (step: string | null, caseInput: Record<string, unknown> = input) =>
  gradeChallengeStep(undefined, { ...reading, step }, { input: caseInput });

describe("gradeChallengeStep", () => {
  it("passes a reading that cites no step", () => {
    expect(grade(null).pass).toBe(true);
    expect(grade(null, { ...input, resultCheck: "matches" }).pass).toBe(true);
  });

  it("passes the literal step that is wrong when the result differs", () => {
    expect(grade("4·3+0·4+5·2=12+0+10=21").pass).toBe(true);
  });

  it("fails a step cited while the result matches: it can only be a step that is right", () => {
    expect(grade("4·3+0·4+5·2=12+0+10=22", { ...input, resultCheck: "matches" }).ruleIds).toEqual([
      "step.unwarranted",
    ]);
    expect(grade("0·4", { ...input, resultCheck: "not_checked" }).ruleIds).toEqual([
      "step.unwarranted",
    ]);
  });

  it("fails a step that holds or that the attempt does not contain, even when the result differs", () => {
    expect(grade("2·3+3·4+1·2=6+12+2=20").ruleIds).toEqual(["step.invalid"]);
    expect(grade("4·3+0·4+5·2=99").ruleIds).toEqual(["step.invalid"]);
  });

  it("rejects a malformed input or output", () => {
    expect(grade(null, { lang: "es" }).pass).toBe(false);
    expect(gradeChallengeStep(undefined, { outcome: "full" }, { input }).ruleIds).toEqual([
      "reading.shape",
    ]);
  });
});
