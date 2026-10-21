import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { renderScene } from "./render.js";
import { riemannSpec, sineSpec } from "./test-fixtures.js";
import { toSvgString } from "./vdom/index.js";

const svgOf = (spec: unknown, params: Record<string, number>): string =>
  toSvgString(renderScene(spec, { params }).tree);

describe("renderScene snapshots", () => {
  it("riemann-area, n = 4", () => {
    expect(svgOf(riemannSpec(), { n: 4 })).toMatchSnapshot();
  });
  it("riemann-area, n = 16", () => {
    expect(svgOf(riemannSpec(), { n: 16 })).toMatchSnapshot();
  });
  it("function-curve with sin", () => {
    expect(svgOf(sineSpec(), { x0: 1 })).toMatchSnapshot();
  });
});

describe("renderScene derived values", () => {
  it("x^2 on [0,1] with riemann_left n=4 gives 0.21875", () => {
    const { derived, degradation } = renderScene(riemannSpec(), { params: { n: 4 } });
    expect(degradation.rung).toBe("none");
    expect(derived["r"]?.["value"]).toBeCloseTo(0.21875, 12);
    expect(derived["sum"]?.["value"]).toBeCloseTo(0.21875, 12);
    expect(derived["r"]?.["error"]).toBeCloseTo(0.21875 - 1 / 3, 6);
  });

  it("evaluates the bound readout of the function-curve fixture at the control value", () => {
    const { derived } = renderScene(sineSpec(), { params: { x0: Math.PI / 2 } });
    expect(derived["fx"]?.["value"]).toBeCloseTo(1, 9);
  });
});

describe("renderScene accessibility", () => {
  it("is a role=img svg with aria-label, title and desc", () => {
    const { tree, a11yText } = renderScene(riemannSpec(), { params: { n: 4 } });
    expect(tree.attrs).toMatchObject({ role: "img", "aria-label": a11yText, lang: "en" });
    const tags = tree.children.map((c) => (typeof c === "string" ? c : c.tag));
    expect(tags.slice(0, 2)).toEqual(["title", "desc"]);
    expect(a11yText).toContain("0.219");
  });

  it("reports the readout as a live region", () => {
    const { live } = renderScene(riemannSpec(), { params: { n: 4 } });
    expect(live).toEqual([
      { id: "sum", politeness: "polite", text: expect.stringContaining("0.22") as string },
    ]);
  });

  it("drops transition styles under reducedMotion", () => {
    const motion = toSvgString(renderScene(riemannSpec(), { params: { n: 4 } }).tree);
    const still = toSvgString(
      renderScene(riemannSpec(), { params: { n: 4 }, reducedMotion: true }).tree,
    );
    expect(motion).toContain("transition");
    expect(still).not.toContain("transition");
  });
});

describe("renderScene bindings", () => {
  it("changing the control only changes the bound props", () => {
    const a = svgOf(riemannSpec(), { n: 4 });
    const b = svgOf(riemannSpec(), { n: 5 });
    expect(a).not.toBe(b);
    expect(a.match(/data-primitive="axes"[^]*?<\/g>/)?.[0]).toBe(
      b.match(/data-primitive="axes"[^]*?<\/g>/)?.[0],
    );
  });
});

describe("renderScene never throws", () => {
  it("for random valid specs built from the two fixtures", () => {
    const spec = fc.oneof(
      fc
        .record({
          expr: fc.constantFrom("x^2", "sin(x)", "x^3 - x", "1 / x", "exp(x)", "sqrt(x)"),
          hi: fc.integer({ min: 1, max: 6 }),
          yMax: fc.integer({ min: 1, max: 50 }),
        })
        .map((r) => riemannSpec(r.expr, [0, r.hi], r.yMax)),
      fc.constant(sineSpec()),
    );
    fc.assert(
      fc.property(
        spec,
        fc.integer({ min: -5, max: 200 }),
        fc.integer({ min: 0, max: 800 }),
        fc.integer({ min: 0, max: 600 }),
        (s, n, width, height) => {
          const result = renderScene(s, { params: { n, x0: n / 10 }, width, height });
          expect(toSvgString(result.tree).startsWith("<svg")).toBe(true);
        },
      ),
      { numRuns: 60 },
    );
  });

  it("for arbitrary junk input", () => {
    fc.assert(
      fc.property(fc.anything(), (input) => renderScene(input).tree.tag === "svg"),
      { numRuns: 60 },
    );
  });
});
