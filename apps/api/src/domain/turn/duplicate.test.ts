import { describe, expect, it } from "vitest";
import { canonicalJson } from "./fingerprint.js";
import { decideDuplicate } from "./duplicate.js";

describe("decideDuplicate", () => {
  it("replays when the fingerprints match", () => {
    expect(decideDuplicate({ fingerprint: "abc" }, "abc")).toBe("replay");
  });

  it("conflicts when the fingerprints differ", () => {
    expect(decideDuplicate({ fingerprint: "abc" }, "abd")).toBe("conflict");
  });

  it.each([
    ["the same body", { a: 1, b: "x" }, { a: 1, b: "x" }, "replay"],
    ["the same body with keys in another order", { a: 1, b: "x" }, { b: "x", a: 1 }, "replay"],
    ["a body with a different value", { a: 1 }, { a: 2 }, "conflict"],
    ["a body with an extra member", { a: 1 }, { a: 1, b: null }, "conflict"],
  ])("decides %s as %s", (_label, first, second, outcome) => {
    const previous = { fingerprint: canonicalJson(first) };
    expect(decideDuplicate(previous, canonicalJson(second))).toBe(outcome);
  });
});
