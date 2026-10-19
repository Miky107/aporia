import { describe, expect, it } from "vitest";
import { renderScene } from "../render.js";
import { riemannSpec } from "../test-fixtures.js";
import { toSvgString } from "../vdom/index.js";

const svg = (annotations: Record<string, unknown>[]): string =>
  toSvgString(renderScene({ ...riemannSpec(), annotations }, { params: { n: 4 } }).tree);

describe("annotations", () => {
  it("paints text, line and ring in model coordinates inside one layer", () => {
    const out = svg([
      { kind: "text", at: { x: 0.5, y: 0.25 }, text: "aquí" },
      { kind: "line", from: { x: 0, y: 0 }, to: { x: 1, y: 1 } },
      { kind: "ring", at: { x: 1, y: 1 }, tone: "accent" },
    ]);
    expect(out).toContain('data-layer="annotations"');
    expect(out).toContain(">aquí</text>");
    expect(out).toContain("<circle");
  });

  it("skips unknown kinds and paints no layer when none is known", () => {
    expect(svg([{ kind: "sparkle" }])).not.toContain("data-layer");
  });

  it("a malformed annotation degrades the scene instead of throwing", () => {
    const result = renderScene({ ...riemannSpec(), annotations: [{ kind: "text", text: "x" }] }, { params: { n: 4 } });
    expect(result.degradation.rung).toBe("table");
  });
});
