import { describe, expect, it } from "vitest";
import { gradeSpanLiteral, sourceTexts } from "./span-literal";

const input = {
  answer: "more rectangles, so the sum gets closer",
  events: [{ text: "I think the area shrinks" }],
};

describe("gradeSpanLiteral", () => {
  it("passes when the span is copied from the learner's answer", () => {
    const result = gradeSpanLiteral(undefined, { span: "more rectangles" }, { input });
    expect(result.pass).toBe(true);
  });

  it("fails when the span is not in the input, with a stable rule id", () => {
    const result = gradeSpanLiteral(undefined, { span: "the integral is exact" }, { input });
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual(["span.not_literal"]);
  });

  it("passes with no span claimed (null or absent)", () => {
    expect(gradeSpanLiteral(undefined, { span: null }, { input }).pass).toBe(true);
    expect(gradeSpanLiteral(undefined, {}, { input }).pass).toBe(true);
  });

  it("checks every quoted part of the text when quotes are requested", () => {
    const expectation = { field: "text", from: "events", quotes: true };
    const good = gradeSpanLiteral(
      expectation,
      { text: 'Ella dice "the area shrinks" y más.' },
      { input },
    );
    const bad = gradeSpanLiteral(expectation, { text: 'Dice "the area grows" aquí.' }, { input });
    expect(good.pass).toBe(true);
    expect(bad.pass).toBe(false);
  });

  it("ignores unquoted words in quotes mode", () => {
    const result = gradeSpanLiteral(
      { field: "text", from: "events", quotes: true },
      { text: "Sin comillas." },
      { input },
    );
    expect(result.pass).toBe(true);
  });

  it("fails a non-text span", () => {
    expect(gradeSpanLiteral(undefined, { span: 3 }, { input }).ruleIds).toEqual(["span.not_text"]);
  });
});

describe("sourceTexts", () => {
  it("reads strings and the text of object entries", () => {
    expect(sourceTexts("a")).toEqual(["a"]);
    expect(sourceTexts([{ text: "b" }, "c", { other: 1 }])).toEqual(["b", "c"]);
    expect(sourceTexts(undefined)).toEqual([]);
  });
});
