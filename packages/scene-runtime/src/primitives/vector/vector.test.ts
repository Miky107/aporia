import type { SceneSpec } from "@aporia/core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createContext } from "../../context.js";
import type { Props } from "../../props/read.js";
import { h, toSvgString } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { toSegment } from "./degrade.js";
import { placeLabel, placeLabelAlong } from "./label.js";
import { vector } from "./index.js";
import { CHAR_W } from "../text-frame/layout.js";

const MODEL: SceneSpec["model"] = { kind: "dataset", data: { x: [0], y: [0] }, checks: [] };
const SIZE = { width: 480, height: 220 };
const axes = { type: "axes", id: "ax", x: { range: [0, 10] }, y: { range: [0, 10] } };
const arrow = {
  type: "vector",
  id: "v",
  on: "ax",
  origin: { x: 1, y: 1 },
  components: { x: "$vx", y: 2 },
  label: "force",
  tone: "accent",
};

function ctxFor(props: readonly Props[], params: Readonly<Record<string, number>> = {}): RenderCtx {
  return createContext({
    model: MODEL,
    props,
    params,
    width: SIZE.width,
    height: SIZE.height,
    reducedMotion: false,
  });
}

/** The svg of the vector at `props[index]`, with `$param` values supplied to the context. */
function paint(
  props: readonly Props[],
  index: number,
  params: Readonly<Record<string, number>> = {},
): string {
  const nodes = vector.render(props[index] ?? {}, ctxFor(props, params));
  const attrs = {
    xmlns: "http://www.w3.org/2000/svg",
    width: SIZE.width,
    height: SIZE.height,
    viewBox: `0 0 ${String(SIZE.width)} ${String(SIZE.height)}`,
  };
  return toSvgString(h("svg", attrs, nodes));
}

describe("vector", () => {
  it("matches the golden", async () => {
    await expect(paint([axes, arrow], 1, { vx: 3 })).toMatchFileSnapshot("__golden__/vector.svg");
  });

  it("derives the norm and the angle from the x axis in radians", () => {
    const derived = vector.derive(arrow, ctxFor([axes, arrow], { vx: 3 }));
    expect(derived).toEqual({ norm: Math.hypot(3, 2), angle: Math.atan2(2, 3) });
  });

  it("describes the magnitude and the angle with the catalog sentence", () => {
    const ctx = ctxFor([axes, arrow], { vx: 3 });
    expect(vector.describe(arrow, vector.derive(arrow, ctx), ctx)).toBe(
      "Vector force with magnitude 3.606 and angle 0.588",
    );
  });

  it("degrades to a segment from the origin to the tip", () => {
    expect(toSegment(arrow, ctxFor([axes, arrow], { vx: 3 }))).toMatchObject({
      from: { x: 1, y: 1 },
      to: { x: 4, y: 3 },
      tone: "accent",
    });
  });
});

describe("vector label placement", () => {
  it("places the label beside the tip and flips it at the right edge", () => {
    expect(placeLabel("force", { x: 464, y: 60 }, SIZE.width, SIZE.height)).toEqual({
      text: "force",
      x: 456,
      y: 52,
      anchor: "end",
    });
  });

  it("places the label below the tip when there is no room above", () => {
    expect(placeLabel("force", { x: 100, y: 5 }, SIZE.width, SIZE.height)).toEqual({
      text: "force",
      x: 108,
      y: 25,
      anchor: "start",
    });
  });

  it("cuts a long label to the canvas width and omits an empty one", () => {
    expect(placeLabel("x".repeat(200), { x: 10, y: 60 }, SIZE.width, SIZE.height)).toEqual({
      text: `${"x".repeat(64)}…`,
      x: 4,
      y: 52,
      anchor: "start",
    });
    expect(placeLabel("", { x: 10, y: 60 }, SIZE.width, SIZE.height)).toBeUndefined();
  });

  it("keeps the label inside the canvas for any tip", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -50, max: 550, noNaN: true }),
        fc.double({ min: -50, max: 300, noNaN: true }),
        (x, y) => {
          const placed = placeLabel("force", { x, y }, SIZE.width, SIZE.height);
          if (placed === undefined) throw new Error("a non-empty label is always placed");
          const width = placed.text.length * CHAR_W;
          const left = placed.anchor === "start" ? placed.x : placed.x - width;
          expect(left).toBeGreaterThanOrEqual(0);
          expect(left + width).toBeLessThanOrEqual(SIZE.width);
          expect(placed.y - 12).toBeGreaterThanOrEqual(0);
          expect(placed.y).toBeLessThanOrEqual(SIZE.height);
        },
      ),
    );
  });
});

describe("vector errors", () => {
  it("throws a RenderError for a malformed origin and without an axes frame", () => {
    expect(() => paint([axes, { ...arrow, origin: 3 }], 1, { vx: 3 })).toThrow(
      "vector.origin must be {x, y}",
    );
    expect(() => paint([arrow], 0)).toThrow("vector needs an axes frame");
  });
});

describe("vector label along the shaft", () => {
  it("labels a rising arrow above its midpoint, away from the tip", () => {
    const placed = placeLabelAlong(
      "r",
      { from: { x: 100, y: 200 }, to: { x: 200, y: 100 } },
      SIZE.width,
      SIZE.height,
    );
    expect(placed?.anchor).toBe("end");
    expect(placed?.x).toBeLessThan(150);
    expect(placed?.y).toBeLessThan(150);
  });

  it("falls back to the tip for a very short arrow", () => {
    const tip = { x: 104, y: 98 };
    expect(
      placeLabelAlong("r", { from: { x: 100, y: 100 }, to: tip }, SIZE.width, SIZE.height),
    ).toEqual(placeLabel("r", tip, SIZE.width, SIZE.height));
  });

  it("keeps the label inside the canvas for any shaft", () => {
    const coord = fc.double({ min: -50, max: 550, noNaN: true });
    fc.assert(
      fc.property(coord, coord, coord, coord, (x1, y1, x2, y2) => {
        const placed = placeLabelAlong(
          "force",
          { from: { x: x1, y: y1 }, to: { x: x2, y: y2 } },
          SIZE.width,
          SIZE.height,
        );
        if (placed === undefined) throw new Error("a non-empty label is always placed");
        const width = placed.text.length * CHAR_W;
        const left = placed.anchor === "start" ? placed.x : placed.x - width;
        expect(left).toBeGreaterThanOrEqual(0);
        expect(left + width).toBeLessThanOrEqual(SIZE.width);
        expect(placed.y - 12).toBeGreaterThanOrEqual(0);
        expect(placed.y).toBeLessThanOrEqual(SIZE.height);
      }),
    );
  });
});
