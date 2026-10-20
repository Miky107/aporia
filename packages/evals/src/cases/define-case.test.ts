import { describe, expect, it } from "vitest";
import { defineCase } from "./define-case";

describe("defineCase", () => {
  it("returns a validated, typed case", () => {
    const evalCase = defineCase({
      id: "demo.task/first",
      task: "demo.task",
      tags: ["demo"],
      input: { text: "hello" },
      expect: { intent: "meta" },
      graders: ["field-match"],
    });
    expect(evalCase.id).toBe("demo.task/first");
    expect(evalCase.tags).toEqual(["demo"]);
  });

  it("throws on invalid input", () => {
    expect(() => defineCase({ id: "x", task: "y", tags: ["t"], input: {}, expect: {}, graders: ["schema"] })).toThrow();
  });
});
