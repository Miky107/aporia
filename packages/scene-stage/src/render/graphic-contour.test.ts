import { expect, it } from "vitest";
import { h, type VNode } from "@aporia/scene-runtime/vdom";
import { immutable } from "@aporia/scene-runtime/motion";
import { pathLength } from "../geometry/paths.js";
import { graphicPaths, graphicViewport } from "./graphic-contour.js";
import { mathParts } from "./math-parts.js";
const viewport = { width: 200, height: 100 };

it("normalizes rounded and percentage SVG geometry with the actual viewport", () => {
  const rect = graphicPaths(h("rect", { width: 100, height: 80, ry: "10%" }), viewport);
  expect(rect[0]?.points[0]).toEqual({ x: 10, y: 0 });
  expect(pathLength(rect)).toBeLessThan(360);
  const circle = graphicPaths(h("circle", { cx: "50%", cy: "50%", r: 10 }), viewport);
  expect(circle[0]?.points[0]).toEqual({ x: 90, y: 50 });
  expect(pathLength(circle)).toBeCloseTo(20 * Math.PI, 1);
  expect(graphicViewport(h("svg", { viewBox: "0 0 200 100" }), viewport)).toEqual(viewport);
});
it("keeps transformed SVG contours contiguous at partial progress and returns exact final geometry", () => {
  const source = h("svg", { viewBox: "0 0 100 100" }, [
    h("path", { id: "line", transform: "scale(20)", d: "M0 0L100 0", fill: "none" }),
  ]);
  const rendered = mathParts(source, "art", { "art.p": { draw: 0.5 } });
  expect(rendered).toBe(source);
  const part = {
    ...source,
    children: [
      {
        ...(source.children[0] as VNode),
        attrs: { ...(source.children[0] as VNode).attrs, "data-math-part": "p" },
      },
    ],
  };
  const mid = mathParts(part, "art", { "art.p": { draw: 0.5 } });
  expect((mid.children[0] as VNode).attrs["d"]).toBe("M0,0 L50,0");
  expect((mid.children[0] as VNode).attrs["stroke-dasharray"]).toBeUndefined();
  expect(mathParts(part, "art")).toBe(part);
});
it("caches immutable source geometry without freezing mutable authored data", () => {
  const frozen = immutable(h("line", { x2: 100 }));
  expect(graphicPaths(frozen, viewport)).toBe(graphicPaths(frozen, viewport));
  const attrs = { x2: 100 },
    mutable: VNode = { tag: "line", attrs, children: [] };
  expect(pathLength(graphicPaths(mutable, viewport))).toBe(100);
  attrs.x2 = 200;
  expect(pathLength(graphicPaths(mutable, viewport))).toBe(200);
});
