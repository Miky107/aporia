import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { gradeVerdictLexicon, verdictTags } from "./verdict-lexicon";

describe("gradeVerdictLexicon", () => {
  it("passes a neutral Socratic question", () => {
    expect(gradeVerdictLexicon(undefined, { say: "What does your intuition say about the sum?" }).pass).toBe(true);
  });

  it("passes a neutral Spanish question", () => {
    expect(gradeVerdictLexicon(undefined, { say: "¿Qué te dice tu intuición sobre la suma?" }).pass).toBe(true);
  });

  it("fails English verdict language, case-insensitively", () => {
    const result = gradeVerdictLexicon(undefined, { say: "CORRECT! Well done." });
    expect(result.pass).toBe(false);
    expect(result.ruleIds?.every((id) => id.startsWith("verdict."))).toBe(true);
    expect(gradeVerdictLexicon(undefined, { say: "That is incorrect." }).pass).toBe(false);
  });

  it("fails Spanish verdict language, case- and accent-insensitively", () => {
    const result = gradeVerdictLexicon(undefined, { say: "¡CORRECTO! Muy bien." });
    expect(result.pass).toBe(false);
    expect(gradeVerdictLexicon(undefined, { say: "Eso es incorrecto." }).pass).toBe(false);
  });

  it("finds verdicts nested in learner text keys and ignores non-text keys", () => {
    expect(gradeVerdictLexicon(undefined, { nested: [{ say: "Correct" }] }).pass).toBe(false);
    expect(verdictTags({ strategyId: "correct" })).toEqual([]);
  });

  it("is total and deterministic over arbitrary JSON", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        expect(gradeVerdictLexicon(undefined, value)).toEqual(gradeVerdictLexicon(undefined, value));
      }),
    );
  });

  it("never flags strings made only of digits", () => {
    fc.assert(fc.property(fc.stringMatching(/^[0-9 ]{0,40}$/u), (say) => gradeVerdictLexicon(undefined, { say }).pass));
  });
});
