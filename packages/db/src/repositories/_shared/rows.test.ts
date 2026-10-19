import { describe, expect, it } from "vitest";
import { EntityNotFoundError, firstOrNull, requireRow } from "./rows";

describe("firstOrNull", () => {
  it("returns the first row or null", () => {
    expect(firstOrNull([1, 2])).toBe(1);
    expect(firstOrNull([])).toBeNull();
  });
});

describe("requireRow", () => {
  it("returns the first row when present", () => {
    expect(requireRow(["a"], "thread")).toBe("a");
  });

  it("throws EntityNotFoundError naming the entity when empty", () => {
    expect(() => requireRow([], "thread")).toThrow(EntityNotFoundError);
    expect(() => requireRow([], "thread")).toThrow(/thread not found/);
  });
});
