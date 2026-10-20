import { describe, expect, it } from "vitest";
import { deferredNote, partitionGraders } from "./deferral";

describe("deferral", () => {
  it("splits runnable and deferred graders, keeping order", () => {
    expect(partitionGraders(["schema", "expr", "expect", "leakage-sem"])).toEqual({
      runnable: ["schema", "expect"],
      deferred: ["expr", "leakage-sem"],
    });
  });

  it("words the note", () => {
    expect(deferredNote("t/a", ["expr", "leakage-sem"])).toBe(
      "deferred grader(s) expr, leakage-sem not implemented yet: t/a",
    );
  });
});
