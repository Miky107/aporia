import { describe, expect, it } from "vitest";
import { minimalPrimitive, shapeHints, SPEC_SHAPE } from "./shape-hints.js";

const spec = { primitives: [{ type: "graph-nodes" }, { type: "table" }] };

describe("shapeHints", () => {
  it("gives the catalog example of the primitive a problem points into", () => {
    const lines = shapeHints(spec, ["primitives[1].rows"]);
    expect(lines[0]).toBe("Minimal valid shape:");
    expect(lines.slice(1)).toEqual([`- table: ${String(minimalPrimitive("table"))}`]);
  });

  it("adds the spec's shape for a problem outside the primitives, with every type in the spec", () => {
    const lines = shapeHints(spec, ["question.expects"]);
    expect(lines).toContain(`- ${SPEC_SHAPE}`);
    expect(lines.some((line) => line.startsWith("- graph-nodes: "))).toBe(true);
    expect(lines.some((line) => line.startsWith("- table: "))).toBe(true);
  });

  it("knows no example for an unknown type", () => {
    expect(minimalPrimitive("no-such-type")).toBeUndefined();
    expect(shapeHints({ primitives: [{ type: "no-such-type" }] }, ["primitives[0]"])).toEqual([]);
  });
});
