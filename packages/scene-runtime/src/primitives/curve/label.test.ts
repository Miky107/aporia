import { describe, expect, it } from "vitest";
import { renderScene } from "../../render.js";
import { sineSpec, withPrimitives } from "../../test-fixtures.js";
import { toSvgString } from "../../vdom/index.js";

const svgOf = (extra: Record<string, unknown>): string =>
  toSvgString(
    renderScene(
      withPrimitives(sineSpec(), { type: "curve", id: "line", on: "ax", of: "0.2*x", ...extra }),
      { params: { x0: 1 }, locale: "en" },
    ).tree,
  );

const group = (svg: string): string =>
  /<g data-primitive="curve" data-id="line"[^]*?(?=<g data-primitive|<\/svg>)/.exec(svg)?.[0] ?? "";

describe("curve label", () => {
  it("draws no text without a label", () => {
    expect(group(svgOf({}))).not.toContain("<text");
  });

  it("names the curve beside its visible end, outside the clip", () => {
    const g = group(svgOf({ label: "tangent" }));
    expect(g).toContain(">tangent</text>");
    expect(g).toMatch(/<g[^>]*clip-path[^>]*><path/);
  });

  it("still names a curve that leaves the frame before its domain ends", () => {
    expect(group(svgOf({ of: "5*x", label: "steep" }))).toContain(">steep</text>");
  });

  it("keeps the name off a rising curve that leaves through the top of a narrow canvas", () => {
    const svg = toSvgString(
      renderScene(
        withPrimitives(sineSpec(), {
          type: "curve",
          id: "line",
          on: "ax",
          of: "x",
          label: "y = x",
        }),
        { params: { x0: 1 }, locale: "en", width: 320, height: 300 },
      ).tree,
    );
    const text = /<text[^>]*text-anchor="start"[^>]*>y = x<\/text>/.exec(group(svg));
    expect(text).not.toBeNull();
  });

  it("cuts a name that fits nowhere instead of dropping it", () => {
    const long = "a very long name for one straight line";
    const svg = toSvgString(
      renderScene(
        withPrimitives(sineSpec(), {
          type: "curve",
          id: "line",
          on: "ax",
          of: "0.2*x",
          label: long,
        }),
        { params: { x0: 1 }, locale: "en", width: 200, height: 200 },
      ).tree,
    );
    expect(group(svg)).toMatch(/<text[^>]*>a very[^<]*<\/text>/);
  });
});
