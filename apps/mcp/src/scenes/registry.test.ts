import { describe, expect, it } from "vitest";
import { allPrimitives, engineOf, primitiveEntry } from "./registry.js";

describe("primitive registry", () => {
  it("finds an entry by its type, returning the same object the list holds", () => {
    const [first] = allPrimitives();
    expect(first).toBeDefined();
    expect(primitiveEntry(first?.type ?? "")).toBe(first);
  });

  it("returns undefined for a type the catalog does not define", () => {
    expect(primitiveEntry("no-such-primitive")).toBeUndefined();
  });

  it("keeps each type once", () => {
    const types = allPrimitives().map((entry) => entry.type);
    expect(new Set(types).size).toBe(types.length);
  });

  it("runs each primitive on the engine and layer its type belongs to", () => {
    expect(engineOf("axes")).toBe("svg");
    expect(engineOf("illustration")).toBe("illustration");
    expect(engineOf("space3d")).toBe("3d");
    expect(engineOf("sandbox")).toBe("sandbox");
    expect(primitiveEntry("illustration")?.layer).toBe(2);
    expect(primitiveEntry("sandbox")?.layer).toBe(3);
    expect(primitiveEntry("axes")?.layer).toBe(1);
  });
});
