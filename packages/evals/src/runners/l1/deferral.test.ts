import { describe, expect, it } from "vitest";
import { deferredNote, partitionGraders } from "./deferral";

describe("deferral", () => {
  it("splits runnable and deferred graders, keeping order", () => {
    expect(partitionGraders(["schema", "policy", "expect", "judge"])).toEqual({
      runnable: ["schema", "expect"],
      deferred: ["policy", "judge"],
    });
  });

  it("words the note", () => {
    expect(deferredNote("t/a", ["policy", "judge"])).toBe(
      "deferred grader(s) policy, judge not implemented yet: t/a",
    );
  });
});
