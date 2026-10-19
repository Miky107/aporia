import { describe, expect, it } from "vitest";
import { GRADER_IDS, isGraderId } from "./ids";
import { GRADERS } from "./registry";

describe("GRADERS registry", () => {
  it("has exactly one implementation per grader id", () => {
    expect(Object.keys(GRADERS).sort()).toEqual([...GRADER_IDS].sort());
    for (const id of GRADER_IDS) {
      expect(typeof GRADERS[id]).toBe("function");
    }
  });

  it("recognises only the declared grader ids", () => {
    expect(isGraderId("range")).toBe(true);
    expect(isGraderId("exact")).toBe(false);
  });
});
