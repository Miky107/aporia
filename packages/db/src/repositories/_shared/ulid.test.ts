import { describe, expect, it } from "vitest";
import { assertUlid, isUlid } from "./ulid";

describe("isUlid", () => {
  it("accepts a canonical 26-character Crockford ULID", () => {
    expect(isUlid("01ARZ3NDEKTSV4RRFFQ69G5FAV")).toBe(true);
  });

  it("rejects a first character above 7 (timestamp overflow)", () => {
    expect(isUlid("81ARZ3NDEKTSV4RRFFQ69G5FAV")).toBe(false);
  });

  it("rejects excluded letters I, L, O and U", () => {
    expect(isUlid("01ARZ3NDEKTSV4RRFFQ69G5FAI")).toBe(false);
    expect(isUlid("01ARZ3NDEKTSV4RRFFQ69G5FAU")).toBe(false);
  });

  it("rejects wrong lengths", () => {
    expect(isUlid("01ARZ3NDEKTSV4RRFFQ69G5FA")).toBe(false);
    expect(isUlid("")).toBe(false);
  });
});

describe("assertUlid", () => {
  it("returns the value when valid", () => {
    expect(assertUlid("01ARZ3NDEKTSV4RRFFQ69G5FAV")).toBe("01ARZ3NDEKTSV4RRFFQ69G5FAV");
  });

  it("throws a RangeError naming the bad value", () => {
    expect(() => assertUlid("not-a-ulid")).toThrow(RangeError);
    expect(() => assertUlid("not-a-ulid")).toThrow(/not-a-ulid/);
  });
});
