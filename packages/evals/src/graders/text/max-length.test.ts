import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_MAX_CHARS, gradeMaxLength, lengthViolations } from "./max-length";

const limits = { maxChars: 100, maxSentences: 3, maxWordsPerSentence: 18 };

describe("gradeMaxLength", () => {
  it("passes short text", () => {
    expect(gradeMaxLength(undefined, { say: "What do you see in the graph?" }).pass).toBe(true);
  });

  it("fails over the character limit from expected", () => {
    const result = gradeMaxLength({ maxChars: 10 }, { say: "What do you see in the graph now?" });
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toContain("length.chars");
  });

  it("reads limits from the oracle (maxLength, tour.maxLength)", () => {
    const say = { say: "A text with a few words in it." };
    expect(gradeMaxLength(undefined, say, { oracle: { maxLength: 5 } }).pass).toBe(false);
    expect(gradeMaxLength(undefined, say, { oracle: { tour: { maxLength: 5 } } }).pass).toBe(false);
    expect(gradeMaxLength({ maxChars: 500 }, say, { oracle: { maxLength: 5 } }).pass).toBe(true);
  });

  it("fails too many sentences and too many words", () => {
    expect(gradeMaxLength(undefined, { say: "One. Two. Three. Four." }).ruleIds).toContain("length.sentences");
    const long = Array.from({ length: 20 }, () => "word").join(" ");
    expect(gradeMaxLength(undefined, { say: long }).ruleIds).toContain("length.words");
  });

  it("rejects malformed limits", () => {
    expect(gradeMaxLength({ maxChars: -1 }, { say: "x" }).pass).toBe(false);
  });

  it("lengthViolations is empty for text under every limit", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-z ]{0,50}$/u), (text) => {
        expect(lengthViolations(text, limits)).toEqual([]);
      }),
    );
    expect(DEFAULT_MAX_CHARS).toBeGreaterThan(0);
  });

  it("any text over maxChars reports length.chars", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-z]{101,200}$/u), (text) => {
        expect(lengthViolations(text, limits)).toContain("length.chars");
      }),
    );
  });
});
