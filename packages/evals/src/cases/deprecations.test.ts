import { describe, expect, it } from "vitest";
import { defineCase } from "./define-case";
import { deprecationNotes } from "./deprecations";

describe("deprecationNotes", () => {
  it("notes max and min with their replacements", () => {
    const evalCase = defineCase({
      id: "t/a",
      task: "t",
      tags: ["x"],
      input: {},
      expect: { confidence: { max: 0.75, min: 0.4 }, ok: { lt: 1 }, contains: { text: ["max"] }, plain: "max" },
      graders: ["expect"],
    });
    expect(deprecationNotes([evalCase])).toEqual([
      'deprecated: t/a expect.confidence uses "max"; use "lte"',
      'deprecated: t/a expect.confidence uses "min"; use "gte"',
    ]);
  });
});
