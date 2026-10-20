import { describe, expect, it } from "vitest";
import { gradeSocraticForm } from "./socratic-form";

describe("gradeSocraticForm", () => {
  it("passes one neutral question", () => {
    expect(gradeSocraticForm(undefined, { say: "What do you expect to happen?" }).pass).toBe(true);
  });

  it("fails and merges rule ids when both parts break", () => {
    const result = gradeSocraticForm(undefined, { say: "Correct. Well done." });
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toContain("form.one_question");
    expect(result.ruleIds?.some((id) => id.startsWith("verdict."))).toBe(true);
    expect(result.score).toBe(0);
  });

  it("gives partial score when only one part fails", () => {
    const result = gradeSocraticForm(undefined, { say: "Look at the graph." });
    expect(result.pass).toBe(false);
    expect(result.score).toBe(0.5);
  });
});
