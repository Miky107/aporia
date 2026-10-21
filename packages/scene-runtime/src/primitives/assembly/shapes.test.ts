import { beforeAll, describe, expect, it } from "vitest";
import { createContext } from "../../context.js";
import type { Props } from "../../props/read.js";
import { loadAllRenderers } from "../../renderers.js";
import { toSvgString, type VNode } from "../../vdom/index.js";
import { boundsOf } from "./geometry.js";
import { frameFor } from "./layout.js";
import { assembly } from "./index.js";
import { parseAssembly } from "./model.js";
import { stretchedWidth } from "./pieces.js";
import { capsulePoints, filletPath, filletSamples, superellipsePoints } from "./shapes.js";

const flush = { taper: 0, bulbs: [1, 1], lobes: [1, 1] } as const;
const width = (pts: readonly { x: number; y: number }[], y0: number, y1: number): number => {
  const band = pts.filter((p) => p.y >= y0 && p.y <= y1);
  return boundsOf(band).w;
};

describe("capsule", () => {
  it("is a closed outline that spans its axis end to end, symmetric when nothing shapes its ends", () => {
    const pts = capsulePoints({ x: 50, y: 10 }, { x: 50, y: 90 }, 10, flush);
    const b = boundsOf(pts);
    expect(b.x).toBeCloseTo(45, 5);
    expect(b.w).toBeCloseTo(10, 5);
    expect(b.y).toBeCloseTo(10, 5);
    expect(b.h).toBeCloseTo(80, 5);
  });

  it("narrows towards its end with taper and swells an end with its bulb", () => {
    const tapered = capsulePoints({ x: 50, y: 0 }, { x: 50, y: 100 }, 10, { ...flush, taper: 0.5 });
    expect(width(tapered, 60, 75)).toBeLessThan(width(tapered, 25, 40));
    const knob = capsulePoints({ x: 50, y: 0 }, { x: 50, y: 100 }, 10, {
      ...flush,
      bulbs: [1, 1.6],
    });
    expect(boundsOf(knob.filter((p) => p.y > 80)).w).toBeGreaterThan(15);
  });

  it("dents a two-lobed end between its lobes", () => {
    const one = capsulePoints({ x: 50, y: 0 }, { x: 50, y: 100 }, 20, flush);
    const two = capsulePoints({ x: 50, y: 0 }, { x: 50, y: 100 }, 20, { ...flush, lobes: [1, 2] });
    const tip = (pts: readonly { x: number; y: number }[]): number =>
      Math.max(...pts.map((p) => p.y));
    expect(tip(two)).toBeLessThan(tip(one));
  });
});

describe("superellipse and fillets", () => {
  it("is an ellipse at n = 2 and squarer above it", () => {
    const round = superellipsePoints({ x: 0, y: 0 }, [10, 5], 2);
    expect(round.every((p) => Math.abs((p.x / 10) ** 2 + (p.y / 5) ** 2 - 1) < 1e-9)).toBe(true);
    const diag = (n: number): number =>
      Math.max(...superellipsePoints({ x: 0, y: 0 }, [10, 10], n).map((p) => p.x + p.y));
    expect(diag(4)).toBeGreaterThan(diag(2));
  });

  it("rounds polygon corners with quarter-curves, sharp only at radius 0", () => {
    const square = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(filletPath(square, true, 2)).toContain("Q");
    expect(filletPath(square, true, 2)).toMatch(/Z$/);
    expect(filletSamples(square, true, 2).some((p) => p.x === 10 && p.y === 0)).toBe(false);
    expect(filletSamples(square, true, 0).some((p) => p.x === 10 && p.y === 0)).toBe(true);
  });
});

const props: Props = {
  type: "assembly",
  id: "rod",
  pieces: [
    {
      id: "rod",
      label: "Rod",
      material: "metal",
      shape: "capsule",
      from: [20, 50],
      to: [80, 50],
      width: 10,
      bulbs: [1.4, 1],
      joint: "turn",
    },
    {
      id: "cord",
      label: "Cord",
      shape: "band",
      material: "fiber",
      from: [20, 20],
      to: [80, 50],
      toJoint: "turn",
      rest: 200,
      width: 2,
      taut: "$a > 10",
    },
  ],
  joints: [{ id: "turn", value: "$a", pivot: [20, 50], min: 0, max: 90 }],
  callouts: [
    { target: "rod" },
    { target: "cord", variants: [{ when: "$a > 10", text: "Cord taut" }] },
  ],
};
const draw = (a: number): string => {
  const ctx = createContext({
    model: { kind: "custom", checks: [] },
    props: [props],
    params: { a },
    width: 640,
    height: 400,
    reducedMotion: true,
  });
  return assembly
    .render(props, ctx)
    .map((n: VNode) => toSvgString(n))
    .join("");
};

describe("bands and the frame", () => {
  beforeAll(async () => {
    await loadAllRenderers();
  });

  it("thins a band stretched past its rest length, never below a floor", () => {
    expect(stretchedWidth(4, 10, 10)).toBe(4);
    expect(stretchedWidth(4, 20, 10)).toBeCloseTo(4 * Math.sqrt(0.5), 5);
    expect(stretchedWidth(4, 1000, 10)).toBeCloseTo(4 * 0.55, 5);
  });

  it("lets a taut expression decide a band's tone over its length, and tags callouts with their piece", () => {
    expect(draw(0)).not.toContain("mat-tension-lo");
    expect(draw(45)).toContain("mat-tension-lo");
    expect(draw(0)).toContain('data-target="cord"');
    expect(draw(0)).not.toContain("data-readout");
    expect(draw(45)).toContain('data-readout="Cord taut"');
  });
});

describe("assembly frame", () => {
  it("keeps the frame still across the joint's limits and puts the columns against the drawing", () => {
    const a = parseAssembly(props);
    const f = frameFor(a, 640, 400, { left: 80, right: 80 });
    expect(f.left.x + f.left.w).toBeLessThanOrEqual(f.drawing.x);
    expect(f.drawing.x - (f.left.x + f.left.w)).toBeLessThan(12);
    expect(f.right.x - (f.drawing.x + f.drawing.w)).toBeLessThan(12);
    expect(f.drawing.h).toBeGreaterThan(0);
  });

  it("fits a slide written as offsets by where its pieces travel, not by the track's own points", () => {
    const slider: Props = {
      type: "assembly",
      id: "pump",
      pieces: [
        {
          id: "piston",
          label: "Piston",
          shape: "outline",
          points: [
            [40, 60],
            [60, 60],
            [60, 70],
            [40, 70],
          ],
          joint: "push",
        },
      ],
      joints: [
        {
          id: "push",
          kind: "slide",
          value: "$a",
          path: [
            [0, 0],
            [0, -20],
          ],
        },
      ],
    };
    const f = frameFor(parseAssembly(slider), 640, 400, { left: 0, right: 0 });
    expect(f.scale).toBeGreaterThan(9);
  });
});
