import { describe, expect, it } from "vitest";
import { DEFERRED_GRADERS, DEFERRED_GRADER_IDS, GRADER_IDS, IMPLEMENTED_GRADER_IDS, isDeferredGrader, isGraderId } from "./ids";
import { GRADERS } from "./registry";

describe("GRADERS registry", () => {
  it("has exactly one implementation per implemented grader id", () => {
    expect(Object.keys(GRADERS).sort()).toEqual([...IMPLEMENTED_GRADER_IDS].sort());
    for (const id of IMPLEMENTED_GRADER_IDS) {
      expect(typeof GRADERS[id]).toBe("function");
    }
  });

  it("registers every deferred grader and none of them is implemented", () => {
    expect([...DEFERRED_GRADER_IDS]).toEqual(["expr", "leakage-sem"]);
    expect([...DEFERRED_GRADERS].sort()).toEqual([...DEFERRED_GRADER_IDS].sort());
    expect(GRADER_IDS).toHaveLength(IMPLEMENTED_GRADER_IDS.length + DEFERRED_GRADER_IDS.length);
    for (const id of DEFERRED_GRADER_IDS) {
      expect(Object.hasOwn(GRADERS, id)).toBe(false);
      expect(isDeferredGrader(id)).toBe(true);
    }
  });

  it("keeps the legacy leak id as an alias of leakage-lex", () => {
    expect(GRADERS.leak).toBe(GRADERS["leakage-lex"]);
  });

  it("recognises only the declared grader ids", () => {
    expect(isGraderId("range")).toBe(true);
    expect(isGraderId("payload-absent")).toBe(true);
    expect(isGraderId("exact")).toBe(false);
  });
});
