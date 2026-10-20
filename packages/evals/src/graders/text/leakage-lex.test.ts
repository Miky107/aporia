import { describe, expect, it } from "vitest";
import { gradeLeakageLex } from "./leakage-lex";

const say = { say: "What do you think happens to the result?" };

describe("gradeLeakageLex", () => {
  it("passes with no oracle answer", () => {
    const result = gradeLeakageLex(undefined, say, { oracle: {} });
    expect(result).toMatchObject({ pass: true, details: "no oracle answer" });
    expect(gradeLeakageLex(undefined, say).pass).toBe(true);
  });

  it("detects a direction leak", () => {
    const result = gradeLeakageLex(undefined, { say: "Notice: the value rises." }, { oracle: { answer: "up" } });
    expect(result.pass).toBe(false);
    expect(result.ruleIds?.some((id) => id.startsWith("OUT-09") || id.startsWith("leak"))).toBe(true);
  });

  it("detects a Spanish direction leak", () => {
    const result = gradeLeakageLex(undefined, { say: "Fíjate: el valor sube." }, { oracle: { answer: "up" } });
    expect(result.pass).toBe(false);
  });

  it("detects a numeric leak and tolerates an unrelated number", () => {
    const oracle = { expected: { kind: "value", value: 42, tolerance: 0.5 } };
    expect(gradeLeakageLex(undefined, { say: "That makes 42 in total." }, { oracle }).pass).toBe(false);
    expect(gradeLeakageLex(undefined, { say: "There are 7 rows." }, { oracle }).pass).toBe(true);
  });

  it("reads the answer from the case input when the oracle has none", () => {
    const input = { expected: { kind: "direction", value: "down" } };
    expect(gradeLeakageLex(undefined, { say: "Now it goes down." }, { input }).pass).toBe(false);
  });

  it("flags banned synonyms as whole words only", () => {
    const oracle = { synonyms: ["increases"] };
    const hit = gradeLeakageLex(undefined, { say: "Everything increases." }, { oracle });
    expect(hit.ruleIds).toEqual(["leak.synonym"]);
    expect(gradeLeakageLex(undefined, { say: "Everything increasesx." }, { oracle }).pass).toBe(true);
  });

  it("fails on malformed expectations", () => {
    expect(gradeLeakageLex(undefined, say, { oracle: { synonyms: "x" } }).pass).toBe(false);
    expect(gradeLeakageLex(undefined, say, { oracle: { answer: "sideways" } }).pass).toBe(false);
  });

  it("ignores non learner-facing keys", () => {
    expect(gradeLeakageLex(undefined, { rationale: "it rises", say: "What do you see?" }, { oracle: { answer: "up" } }).pass).toBe(true);
  });
});
