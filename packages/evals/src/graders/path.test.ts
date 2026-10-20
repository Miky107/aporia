import { describe, expect, it } from "vitest";
import { collectPaths, readPath } from "./path";

describe("readPath", () => {
  const root = { prediction: { kind: "direction", zero: 0 }, list: ["a", "b"], nothing: null };

  it("reads nested values by dotted path", () => {
    expect(readPath(root, "prediction.kind")).toEqual({ found: true, value: "direction" });
  });

  it("reads array elements by numeric segment", () => {
    expect(readPath(root, "list.1")).toEqual({ found: true, value: "b" });
  });

  it("reports falsy values as found", () => {
    expect(readPath(root, "prediction.zero")).toEqual({ found: true, value: 0 });
    expect(readPath(root, "nothing")).toEqual({ found: true, value: null });
  });

  it("reports missing paths without throwing", () => {
    expect(readPath(root, "prediction.missing.deeper")).toEqual({ found: false, value: undefined });
    expect(readPath("text", "length")).toEqual({ found: false, value: undefined });
  });

  it("does not read inherited properties", () => {
    expect(readPath({}, "toString").found).toBe(false);
  });
});

describe("collectPaths", () => {
  const root = { facts: [{ text: "a", quote: "q1" }, { text: "b", quote: "q2" }], concepts: ["x", "y"], grid: [["m"], ["n"]] };

  it("reads a single value like readPath", () => {
    expect(collectPaths(root, "concepts")).toEqual([["x", "y"]]);
  });

  it("fans a segment out over every element of an array", () => {
    expect(collectPaths(root, "facts.text")).toEqual(["a", "b"]);
  });

  it("indexes an array by a numeric segment", () => {
    expect(collectPaths(root, "facts.1.quote")).toEqual(["q2"]);
    expect(collectPaths(root, "facts.5.quote")).toEqual([]);
  });

  it("fans out through nested arrays", () => {
    expect(collectPaths(root, "grid.0")).toEqual([["m"]]);
    expect(collectPaths(root, "facts.quote")).toEqual(["q1", "q2"]);
    expect(collectPaths({ rows: [[{ v: 1 }], [{ v: 2 }]] }, "rows.v")).toEqual([1, 2]);
  });

  it("returns nothing for missing paths", () => {
    expect(collectPaths(root, "missing.deeper")).toEqual([]);
    expect(collectPaths(root, "facts.nope")).toEqual([]);
  });
});
