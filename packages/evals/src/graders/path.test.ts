import { describe, expect, it } from "vitest";
import { readPath } from "./path";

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
