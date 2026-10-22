// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { drawnHeight, fittedHeight, shrinks } from "./fit.js";

describe("fit to the drawing", () => {
  it("shrinks only figures made of self-laid-out structures", () => {
    expect(shrinks({ primitives: [{ type: "graph-nodes" }, { type: "callouts" }] })).toBe(true);
    expect(shrinks({ primitives: [{ type: "graph-nodes" }, { type: "axes" }] })).toBe(false);
    expect(shrinks({ primitives: [] })).toBe(false);
  });

  it("keeps air around the drawing and skips savings not worth a second layout", () => {
    expect(fittedHeight(456, 240)).toBe(264);
    expect(fittedHeight(456, 420)).toBe(456);
    expect(fittedHeight(456, 40)).toBe(200);
  });

  it("measures nothing without a layout", () => {
    const host = document.createElement("div");
    expect(drawnHeight(host)).toBeUndefined();
    host.innerHTML = "<svg></svg>";
    expect(drawnHeight(host)).toBeUndefined();
  });
});
