import { describe, expect, it } from "vitest";
import { LIMITS, assertMaxLength } from "./validation";

describe("assertMaxLength", () => {
  it("accepts a value exactly at the limit", () => {
    const title = "a".repeat(LIMITS.threadTitle);
    expect(assertMaxLength(title, LIMITS.threadTitle, "thread.title")).toBe(title);
  });

  it("rejects a value one character over the limit, naming the field", () => {
    expect(() => assertMaxLength("a".repeat(LIMITS.pinnedName + 1), LIMITS.pinnedName, "moment.pinnedName")).toThrow(
      /moment\.pinnedName must be at most 60 characters/,
    );
  });

  it("matches the contract limits (title 80, pinnedName 60)", () => {
    expect(LIMITS).toEqual({ threadTitle: 80, momentTitle: 80, pinnedName: 60, listPage: 200 });
  });
});
