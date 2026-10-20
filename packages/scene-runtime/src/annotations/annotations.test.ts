import { describe, expect, it } from "vitest";
import { renderScene } from "../render.js";
import { riemannSpec } from "../test-fixtures.js";
import { toSvgString } from "../vdom/index.js";

const svg = (annotations: Record<string, unknown>[]): string =>
  toSvgString(renderScene({ ...riemannSpec(), annotations }, { params: { n: 4 } }).tree);

describe("annotations", () => {
  it("paints text, line and ring at tuple coordinates inside one layer", () => {
    const out = svg([
      { type: "text", at: [0.5, 0.25], text: "here" },
      { type: "line", from: [0, 0], to: [1, 1] },
      { type: "ring", at: [1, 1], r: 8 },
    ]);
    expect(out).toContain('data-layer="annotations"');
    expect(out).toContain(">here</text>");
    expect(out).toContain("<circle");
  });

  it("skips unknown types and paints no layer when none is known", () => {
    expect(svg([{ type: "sparkle" }])).not.toContain("data-layer");
  });

  it("a malformed annotation degrades the scene instead of throwing", () => {
    const result = renderScene({ ...riemannSpec(), annotations: [{ type: "text", text: "x" }] }, { params: { n: 4 } });
    expect(result.degradation.rung).toBe("table");
  });
});
