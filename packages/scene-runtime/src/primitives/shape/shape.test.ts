import { validateScene, type SceneSpec } from "@aporia/core";
import { CATALOG_RULES, PRIMITIVES } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { renderScene } from "../../render.js";
import type { Props } from "../../props/read.js";
import { riemannSpec, withPrimitives } from "../../test-fixtures.js";
import { h, toSvgString, type VNode } from "../../vdom/index.js";
import { contextFor, outOfBounds } from "../text-structure.harness.js";
import { shape } from "./index.js";

const W = 480;
const H = 220;
const axes = { type: "axes", id: "ax", x: { range: [0, 4] }, y: { range: [0, 4] } };
const circle = {
  type: "shape",
  id: "c",
  on: "ax",
  kind: "circle",
  center: [2, 2],
  radius: 2,
  tone: "accent",
};
const square = {
  type: "shape",
  id: "sq",
  on: "ax",
  kind: "polygon",
  points: [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  fill: true,
  tone: "muted",
};

/** Derived area of a shape drawn on the reference axes. */
const areaOf = (target: Props): number =>
  Number(shape.derive(target, contextFor([axes, target], W, H))["area"]);

/** Nodes of a shape drawn on the reference axes. */
const drawn = (target: Props): VNode[] => shape.render(target, contextFor([axes, target], W, H));

describe("shape derived area", () => {
  it("is pi r^2 for a circle of radius 2 within 1e-9", () => {
    expect(Math.abs(areaOf(circle) - Math.PI * 4)).toBeLessThan(1e-9);
  });

  it("is the shoelace area of a polygon: the unit square is 1", () => {
    expect(areaOf(square)).toBe(1);
  });

  it("is the shoelace area of a triangle: base 4, height 3 gives 6", () => {
    expect(
      areaOf({
        ...square,
        points: [
          [0, 0],
          [4, 0],
          [0, 3],
        ],
      }),
    ).toBe(6);
  });

  it("is 0 for a polygon with two points, and rendering it throws", () => {
    const line = {
      ...square,
      points: [
        [0, 0],
        [3, 3],
      ],
    };
    expect(areaOf(line)).toBe(0);
    expect(() => drawn(line)).toThrow(/at least 3 points/);
  });
});

describe("shape validation", () => {
  it.each([0, -1])("rejects a radius of %s in derive and render", (radius) => {
    const bad = { ...circle, radius };
    expect(() => areaOf(bad)).toThrow(/radius must be greater than 0/);
    expect(() => drawn(bad)).toThrow(/radius must be greater than 0/);
  });

  it.each([
    [Number.POSITIVE_INFINITY, 0],
    [Number.NaN, 1],
  ])("rejects a non-finite center (%s, %s)", (x, y) => {
    expect(() => drawn({ ...circle, center: [x, y] })).toThrow(/must be a finite number/);
  });
});

describe("shape radius bound to a parameter", () => {
  /** The reference figure plus a circle whose radius is the declared parameter `r`, bound to `c.radius`. */
  const withRadius = (radius: unknown): SceneSpec => {
    const spec = withPrimitives(riemannSpec(), {
      type: "shape",
      id: "c",
      on: "ax",
      kind: "circle",
      center: [0.5, 0.5],
      radius,
    });
    return {
      ...spec,
      model: {
        ...spec.model,
        params: { ...spec.model.params, r: { init: 2, range: [0.5, 3], step: 0.5 } },
      },
      bindings: [...(spec.bindings ?? []), { param: "r", to: ["c.radius"] }],
    };
  };

  it("takes its area from the parameter", () => {
    expect(
      Number(renderScene(withRadius("$r"), { params: { r: 2 } }).derived["c"]?.["area"]),
    ).toBeCloseTo(4 * Math.PI, 9);
  });

  it("follows the parameter when it changes", () => {
    expect(
      Number(renderScene(withRadius("$r"), { params: { r: 1 } }).derived["c"]?.["area"]),
    ).toBeCloseTo(Math.PI, 9);
  });
});

describe("shape description", () => {
  it("names the kind and the area with the catalog template", () => {
    const ctx = contextFor([axes, circle], W, H);
    expect(shape.describe(circle, shape.derive(circle, ctx), ctx)).toBe("circle with area 12.566");
    const squareCtx = contextFor([axes, square], W, H);
    expect(shape.describe(square, shape.derive(square, squareCtx), squareCtx)).toBe(
      "polygon with area 1",
    );
  });
});

describe("shape frame", () => {
  it("needs an axes frame", () => {
    expect(() => shape.render(circle, contextFor([circle], W, H))).toThrow(/needs an axes frame/);
  });

  it("is frame-compatible in a composed scene and rejects an unknown frame", () => {
    const rules = { rules: CATALOG_RULES.rules, primitives: PRIMITIVES };
    const onAxes = withPrimitives(riemannSpec(), {
      type: "shape",
      id: "c",
      on: "ax",
      kind: "circle",
      center: [0.5, 0.5],
      radius: 0.2,
    });
    const onNothing = withPrimitives(riemannSpec(), {
      type: "shape",
      id: "c",
      on: "nowhere",
      kind: "circle",
      center: [0.5, 0.5],
      radius: 0.2,
    });
    expect(validateScene(onAxes, rules).ok).toBe(true);
    expect(validateScene(onNothing, rules).ok).toBe(false);
  });

  it("draws inside the plot", () => {
    expect([...drawn(circle), ...drawn(square)].flatMap((n) => outOfBounds(n, W, H))).toEqual([]);
  });
});

describe("shape golden", () => {
  it("matches the golden", async () => {
    const nodes = [...drawn(circle), ...drawn(square)];
    const svg = toSvgString(
      h(
        "svg",
        {
          xmlns: "http://www.w3.org/2000/svg",
          width: W,
          height: H,
          viewBox: `0 0 ${String(W)} ${String(H)}`,
        },
        nodes,
      ),
    );
    await expect(svg).toMatchFileSnapshot("__golden__/shape.svg");
  });
});

describe("shape regions", () => {
  const region = (points: number[][], label?: string): Props => ({
    type: "shape",
    id: "reg",
    on: "ax",
    kind: "polygon",
    points,
    fill: true,
    tone: "tension",
    ...(label ? { label } : {}),
  });
  const paint = (p: Props): string =>
    toSvgString(h("svg", {}, shape.render(p, contextFor([axes, p], W, H))));

  it("draws a faint labeled fill for a region", () => {
    const svg = paint(
      region(
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        "throat",
      ),
    );
    expect(svg).toContain('fill-opacity="0.12"');
    expect(svg).toContain(">throat</text>");
  });

  it("outlines a filled shape that would cover most of the plot", () => {
    const svg = paint(
      region([
        [0, 0],
        [4, 0],
        [4, 4],
        [0, 4],
      ]),
    );
    expect(svg).toContain('fill="none"');
  });
});
