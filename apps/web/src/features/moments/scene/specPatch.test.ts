import { describe, expect, it } from "vitest";

import { applySpecPatch, SpecPatchError } from "./specPatch";

const DOC = { a: { b: [1, 2, 3] }, "x/y": 1, keep: { deep: true } };

describe("applySpecPatch", () => {
  it("adds, replaces and removes without mutating the input", () => {
    const snapshot = structuredClone(DOC);
    const result = applySpecPatch(DOC, [
      { op: "add", path: "/a/b/1", value: 9 },
      { op: "replace", path: "/a/b/0", value: 0 },
      { op: "remove", path: "/a/b/3" },
      { op: "add", path: "/a/c", value: "new" },
    ]);
    expect(result).toEqual({ a: { b: [0, 9, 2], c: "new" }, "x/y": 1, keep: { deep: true } });
    expect(DOC).toEqual(snapshot);
  });

  it("keeps the identity of untouched branches", () => {
    const result = applySpecPatch(DOC, [{ op: "replace", path: "/a/b/0", value: 7 }]) as typeof DOC;
    expect(result.keep).toBe(DOC.keep);
  });

  it("appends with '-' and unescapes pointer tokens", () => {
    const result = applySpecPatch(DOC, [
      { op: "add", path: "/a/b/-", value: 4 },
      { op: "replace", path: "/x~1y", value: 2 },
    ]) as typeof DOC;
    expect(result.a.b).toEqual([1, 2, 3, 4]);
    expect(result["x/y"]).toBe(2);
  });

  it("supports move and copy", () => {
    const result = applySpecPatch(DOC, [
      { op: "copy", from: "/keep", path: "/copied" },
      { op: "move", from: "/a/b", path: "/moved" },
    ]);
    expect(result).toEqual({
      a: {},
      "x/y": 1,
      keep: { deep: true },
      copied: { deep: true },
      moved: [1, 2, 3],
    });
  });

  it("replaces the whole document at the empty pointer", () => {
    expect(applySpecPatch(DOC, [{ op: "replace", path: "", value: 5 }])).toBe(5);
  });

  it.each([
    [{ op: "replace", path: "/nope", value: 1 }],
    [{ op: "remove", path: "/a/b/9" }],
    [{ op: "frobnicate", path: "/a" }],
    [{ op: "add", path: "a" }],
  ])("rejects an invalid op %j", (operation) => {
    expect(() => applySpecPatch(DOC, [operation])).toThrow(SpecPatchError);
  });
});
