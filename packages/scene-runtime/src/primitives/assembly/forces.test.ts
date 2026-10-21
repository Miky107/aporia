import { describe, expect, it } from "vitest";
import { createContext } from "../../context.js";
import type { Props } from "../../props/read.js";
import { h, toSvgString, type VNode } from "../../vdom/index.js";
import { assembly } from "./index.js";
import { parseAssembly } from "./model.js";
import { forceReach } from "./forces.js";
import type { Pt } from "./geometry.js";
import { solvePose } from "./kinematics.js";

const SIZE = { width: 640, height: 400 };

/** A generic body on a tilting support with three arrows: one fixed direction, two measured in the body's frame. */
const body = (forces: unknown[]): Props => ({
  type: "assembly",
  id: "body",
  pieces: [
    {
      id: "support",
      label: "Support",
      material: "metal",
      points: [
        [10, 70],
        [90, 70],
        [90, 80],
        [10, 80],
      ],
      smooth: false,
    },
    {
      id: "block",
      label: "Block",
      material: "wood",
      points: [
        [40, 56],
        [60, 56],
        [60, 70],
        [40, 70],
      ],
      smooth: false,
      joint: "tilt",
    },
  ],
  joints: [{ id: "tilt", value: "$tilt", pivot: [50, 70], min: 0, max: 90 }],
  forces,
});

const pull = { at: "block", angle: 90, magnitude: "$load", label: "Pull" };
const lift = { at: "block", angle: -90, relative: true, magnitude: 20, label: "Lift" };

const renderForces = (props: Props, params: Record<string, number>): VNode[] => {
  const ctx = createContext({
    model: { kind: "custom", checks: [] },
    props: [props],
    params,
    width: SIZE.width,
    height: SIZE.height,
    reducedMotion: true,
  });
  return assembly.render(props, ctx);
};

function find(node: VNode, test: (n: VNode) => boolean, out: VNode[] = []): VNode[] {
  if (test(node)) out.push(node);
  for (const c of node.children) if (typeof c !== "string") find(c, test, out);
  return out;
}

const arrows = (props: Props, params: Record<string, number>): VNode[] =>
  renderForces(props, params).flatMap((root) =>
    find(root, (n) => n.attrs["data-force"] !== undefined),
  );

interface Vec {
  readonly x: number;
  readonly y: number;
  readonly length: number;
}

/** Pixel values are written to two decimals, so positions agree to a few hundredths. */
const PIXEL = 1;

/** The arrow as a vector in pixels, from its base dot to the tip of its head (the polygon's first point). */
function vectorOf(arrow: VNode): Vec {
  const dot = find(arrow, (n) => n.tag === "circle")[0];
  const head = find(arrow, (n) => n.tag === "polygon")[0];
  const tip = String(head?.attrs["points"]).split(" ")[0]?.split(",").map(Number) ?? [0, 0];
  const x = (tip[0] ?? 0) - Number(dot?.attrs["cx"]);
  const y = (tip[1] ?? 0) - Number(dot?.attrs["cy"]);
  return { x, y, length: Math.hypot(x, y) };
}

/** The vector of the first arrow drawn for these params. */
function vec(forces: unknown[], params: Record<string, number>): Vec {
  const arrow = arrows(body(forces), params)[0];
  if (arrow === undefined) throw new Error("no arrow drawn");
  return vectorOf(arrow);
}

const labelOf = (forces: unknown[], load: number): unknown =>
  arrows(body(forces), { tilt: 0, load })[0]?.attrs["data-label"];

describe("assembly forces", () => {
  it("draws one named arrow per force from the piece it acts on, labelled", () => {
    const drawn = arrows(body([pull, lift]), { tilt: 0, load: 20 });
    expect(drawn.map((a) => a.attrs["data-force"])).toEqual(["block", "block"]);
    expect(drawn.map((a) => a.attrs["data-label"])).toEqual(["Pull", "Lift"]);
    expect(toSvgString(h("g", {}, drawn))).toContain(">Pull<");
  });

  it("scales the arrow with its magnitude expression, so a change in a param is a change in length", () => {
    const short = vec([pull], { tilt: 0, load: 10 });
    const long = vec([pull], { tilt: 0, load: 30 });
    expect(long.length / short.length).toBeCloseTo(3, 1);
    expect(long.y).toBeGreaterThan(0);
    expect(long.x).toBeCloseTo(0, PIXEL);
  });

  it("turns an arrow measured in the piece's frame with the piece's joint, and leaves a fixed one alone", () => {
    const flat = arrows(body([pull, lift]), { tilt: 0, load: 20 }).map(vectorOf);
    const tilted = arrows(body([pull, lift]), { tilt: 90, load: 20 }).map(vectorOf);
    const [flatPull, flatLift] = flat as [Vec, Vec];
    const [tiltedPull, tiltedLift] = tilted as [Vec, Vec];
    expect(flatLift.y).toBeLessThan(0);
    expect(flatLift.x).toBeCloseTo(0, PIXEL);
    expect(tiltedLift.y).toBeCloseTo(0, PIXEL);
    expect(Math.abs(tiltedLift.x)).toBeGreaterThan(10);
    expect(tiltedPull.x).toBeCloseTo(flatPull.x, PIXEL);
    expect(tiltedPull.y).toBeCloseTo(flatPull.y, PIXEL);
  });

  it("hides a zero arrow, flips a negative one and never draws past the longest reach", () => {
    expect(arrows(body([pull]), { tilt: 0, load: 0 })).toHaveLength(0);
    const down = vec([pull], { tilt: 0, load: 20 });
    const flipped = vec([pull], { tilt: 0, load: -20 });
    expect(flipped.y).toBeCloseTo(-down.y, PIXEL);
    const huge = vec([pull], { tilt: 0, load: 5000 });
    const capped = vec([pull], { tilt: 0, load: 60 });
    expect(huge.length).toBeCloseTo(capped.length, PIXEL);
  });

  it("switches a label to the variant whose condition holds, and shows an arrow only while its condition holds", () => {
    const regime = {
      ...pull,
      variants: [{ when: "$load >= 30", text: "Pull, past the limit" }],
      active: "$load > 5",
    };
    expect(labelOf([regime], 10)).toBe("Pull");
    expect(labelOf([regime], 40)).toBe("Pull, past the limit");
    expect(arrows(body([regime]), { tilt: 0, load: 3 })).toHaveLength(0);
  });

  it("holds an arrow back until its stage", () => {
    const staged = { ...pull, stage: 2 };
    expect(arrows({ ...body([staged]), step: 1 }, { tilt: 0, load: 20 })).toHaveLength(0);
    expect(arrows({ ...body([staged]), step: 2 }, { tilt: 0, load: 20 })).toHaveLength(1);
  });
});

describe("assembly forces in the frame", () => {
  it("keeps room for the longest arrow: it stays inside the canvas and the figure does not rescale", () => {
    const longest = { ...pull, max: 60 };
    const arrow = arrows(body([longest]), { tilt: 0, load: 60 })[0] as VNode;
    const dot = find(arrow, (n) => n.tag === "circle")[0];
    const tipY = Number(dot?.attrs["cy"]) + vectorOf(arrow).y;
    expect(tipY).toBeGreaterThan(0);
    expect(tipY).toBeLessThan(SIZE.height);
    const supportAt = (load: number): string => {
      const root = renderForces(body([longest]), { tilt: 0, load })[0] as VNode;
      return toSvgString(find(root, (n) => n.attrs["data-piece"] === "support")[0] as VNode);
    };
    expect(supportAt(10)).toBe(supportAt(60));
  });

  it("reserves each arrow's base and furthest tip for the frame, and none for an arrow on a missing piece", () => {
    const a = parseAssembly(body([{ ...pull, max: 40 }]));
    const ctx = createContext({
      model: { kind: "custom", checks: [] },
      props: [body([pull])],
      params: { tilt: 0, load: 10 },
      width: SIZE.width,
      height: SIZE.height,
      reducedMotion: true,
    });
    const pose = solvePose(a, ctx);
    const [base, tip] = forceReach(a, ctx)(pose) as [Pt, Pt];
    expect(Math.hypot(tip.x - base.x, tip.y - base.y)).toBeCloseTo(43, 6);
    const missing = { ...a, forces: a.forces.map((f) => ({ ...f, at: "nowhere" })) };
    expect(forceReach(missing, ctx)(pose)).toEqual([]);
  });
});
