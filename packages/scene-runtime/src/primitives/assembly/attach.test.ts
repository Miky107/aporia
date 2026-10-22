import { describe, expect, it } from "vitest";
import type { Props } from "../../props/read.js";
import { detachedJoints } from "./attach.js";
import { parseAssembly, type Assembly } from "./model.js";

/** Two rods meeting end to end, the moving one hinged a few units off where they touch (as a composer places it by eye). */
const hinged = (extra: Partial<Record<"joint" | "pieces", unknown>> = {}): Props => ({
  type: "assembly",
  id: "pair",
  pieces: [
    {
      id: "upper",
      label: "Upper rod",
      material: "bone",
      shape: "capsule",
      from: [50, 0],
      to: [50, 52],
      width: 12,
      bulbs: [1, 1.55],
    },
    {
      id: "lower",
      label: "Lower rod",
      material: "bone",
      shape: "capsule",
      from: [50, 61],
      to: [50, 99],
      width: 10,
      taper: 0.3,
      bulbs: [1.55, 1.1],
      joint: "hinge",
    },
    ...((extra.pieces as unknown[] | undefined) ?? []),
  ],
  joints: [
    {
      id: "hinge",
      value: "$angle",
      pivot: [50, 56],
      min: 0,
      max: 120,
      ...((extra.joint as object | undefined) ?? {}),
    },
  ],
});

const pivotOf = (a: Assembly, id: string): { x: number; y: number } | undefined =>
  a.joints.find((j) => j.id === id)?.pivot;
const withPivot = (a: Assembly, id: string, pivot: { x: number; y: number }): Assembly => ({
  ...a,
  joints: a.joints.map((j) => (j.id === id ? { ...j, pivot } : j)),
});

const lever: Props = {
  type: "assembly",
  id: "lever",
  pieces: [
    {
      id: "base",
      label: "Base",
      material: "metal",
      points: [
        [24, 80],
        [76, 80],
        [84, 94],
        [16, 94],
      ],
      smooth: false,
      round: 2,
    },
    {
      id: "arm",
      label: "Arm",
      material: "metal",
      shape: "capsule",
      from: [50, 48],
      to: [92, 48],
      width: 8,
      taper: 0.3,
      bulbs: [1.4, 1],
      joint: "hinge",
    },
  ],
  joints: [{ id: "hinge", value: "$angle", pivot: [50, 48], min: 0, max: 60 }],
};

const pendulum: Props = {
  type: "assembly",
  id: "pendulum",
  pieces: [
    {
      id: "mount",
      label: "Mount",
      material: "metal",
      points: [
        [40, 2],
        [60, 2],
        [60, 10],
        [40, 10],
      ],
      smooth: false,
    },
    {
      id: "rod",
      label: "Rod",
      material: "metal",
      shape: "capsule",
      from: [50, 10],
      to: [50, 70],
      width: 3,
      joint: "swing",
    },
  ],
  joints: [{ id: "swing", value: "$angle", pivot: [50, 10], min: -40, max: 40 }],
};

describe("attached joints", () => {
  it("moves a hinge placed off the contact onto the fixed rod's end centre, so the moving rod stays attached", () => {
    const a = parseAssembly(hinged());
    const pivot = pivotOf(a, "hinge");
    expect(pivot?.x).toBeCloseTo(50, 6);
    expect(pivot?.y).toBeCloseTo(42.7, 6);
    expect(detachedJoints(a)).toEqual([]);
    expect(detachedJoints(withPivot(a, "hinge", { x: 50, y: 56 }))).toEqual(["hinge"]);
  });

  it("never moves a pivot pinned to a spot, and resolves the spot to the piece's cap centre", () => {
    const a = parseAssembly(hinged({ joint: { pivotAt: "lower.from" } }));
    const pivot = pivotOf(a, "hinge");
    expect(pivot?.x).toBeCloseTo(50, 6);
    expect(pivot?.y).toBeCloseTo(68.75, 6);
  });

  it("never moves a pivot written with keepPivot", () => {
    expect(pivotOf(parseAssembly(hinged({ joint: { keepPivot: true } })), "hinge")).toEqual({
      x: 50,
      y: 56,
    });
  });

  it("keeps the composer's pivot when nothing touches the moving piece", () => {
    expect(pivotOf(parseAssembly(lever), "hinge")).toEqual({ x: 50, y: 48 });
  });

  it("keeps the composer's pivot when it already holds the contact", () => {
    const p = parseAssembly(pendulum);
    expect(pivotOf(p, "swing")).toEqual({ x: 50, y: 10 });
    expect(detachedJoints(p)).toEqual([]);
  });
});

describe("attached joints that follow other joints", () => {
  it("chains a joint whose piece sits on another joint's piece to that joint", () => {
    const a = parseAssembly({
      ...hinged({
        pieces: [
          {
            id: "cap",
            label: "Cap",
            material: "bone",
            shape: "ellipse",
            center: [50, 101],
            radii: [5, 2],
            joint: "tip",
          },
        ],
      }),
      joints: [
        { id: "hinge", value: "$angle", pivot: [50, 56], min: 0, max: 120 },
        { id: "tip", value: "$angle * 0.2", pivot: [50, 99], min: 0, max: 24 },
      ],
    });
    expect(a.joints.find((j) => j.id === "tip")?.parent).toBe("hinge");
    expect(a.joints.find((j) => j.id === "hinge")?.parent).toBeUndefined();
  });

  it("fastens a band end lying on a moving piece to that piece's joint, and leaves an end on a fixed piece free", () => {
    const a = parseAssembly(
      hinged({
        pieces: [
          {
            id: "strap",
            label: "Strap",
            shape: "band",
            material: "fiber",
            from: [50, 30],
            to: [50, 80],
            rest: 50,
          },
        ],
      }),
    );
    const strap = a.pieces.find((p) => p.id === "strap");
    expect(strap?.toJoint).toBe("hinge");
    expect(strap?.fromJoint).toBeUndefined();
  });

  it("plans from geometry only, so the same figure at another param value attaches the same way", () => {
    const one = parseAssembly(hinged());
    const two = parseAssembly({ ...hinged(), step: 2 });
    expect(pivotOf(two, "hinge")).toEqual(pivotOf(one, "hinge"));
  });
});
