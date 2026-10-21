import type { SceneSpec } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { verifyScene } from "../scene/verify.js";

/** Two rods that touch at the fixed rod's right end; `pivotAt` says which end the moving rod turns on. */
const arm = (pivotAt: string, pivot: [number, number]): SceneSpec =>
  ({
    version: "2",
    model: {
      kind: "custom",
      params: { angle: { init: 20, range: [0, 90], step: 1 } },
      checks: [{ invariant: "angle >= 0" }],
    },
    primitives: [
      {
        type: "assembly",
        id: "arm",
        pieces: [
          {
            id: "base",
            label: "Base rod",
            material: "bone",
            shape: "capsule",
            from: [20, 50],
            to: [80, 50],
            width: 14,
          },
          {
            id: "swing",
            label: "Swinging rod",
            material: "bone",
            shape: "capsule",
            from: [82, 50],
            to: [95, 50],
            width: 8,
            joint: "elbow",
          },
        ],
        joints: [{ id: "elbow", kind: "rotate", value: "$angle", min: 0, max: 90, pivotAt, pivot }],
      },
    ],
    interaction: [
      { kind: "slider", id: "i-angle", label: "Bend", sets: "angle", range: [0, 90], step: 1 },
    ],
  }) as unknown as SceneSpec;

const FIRST = { maxRung: "primitive" } as const;

describe("verifyScene with a joint that comes apart", () => {
  it("fails softly, naming the joint and what to change", () => {
    const checked = verifyScene(arm("base.from", [20, 50]), FIRST);
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.soft).toBe(true);
    expect(checked.errors).toHaveLength(1);
    expect(checked.errors[0]).toMatch(/^display detached: .*arm\.elbow.*pivotAt/);
  });

  it("accepts the same figure once the joint turns on the end the pieces touch at", () => {
    expect(verifyScene(arm("base.to", [80, 50]), FIRST).ok).toBe(true);
  });
});

/** The same arm with the joint declared but set on no piece; a band that tightens keeps the slider alive, so only the joint is idle. */
function idleArm(): SceneSpec {
  const spec = arm("base.to", [80, 50]) as unknown as {
    primitives: { pieces: Record<string, unknown>[] }[];
  };
  const pieces = spec.primitives[0]?.pieces ?? [];
  const swing = pieces.find((p) => p["id"] === "swing");
  if (swing !== undefined) delete swing["joint"];
  pieces.push({
    id: "lig",
    label: "Ligament",
    material: "fiber",
    shape: "band",
    from: [30, 50],
    to: [70, 50],
    width: 2,
    taut: "$angle < 45",
  });
  return spec as unknown as SceneSpec;
}

describe("verifyScene with a joint that turns no piece", () => {
  it("fails softly, naming the joint and the piece field to set", () => {
    const checked = verifyScene(idleArm(), FIRST);
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.soft).toBe(true);
    expect(checked.errors).toHaveLength(1);
    expect(checked.errors[0]).toMatch(/^display idle: arm\.elbow turns no piece; set joint/);
  });
});

/** The arm with a ligament from the fixed rod to a point on the swinging rod's side, too far off it for the runtime to fasten. */
function bandedArm(band: Record<string, unknown> = {}): SceneSpec {
  const spec = arm("base.to", [80, 50]) as unknown as {
    primitives: { pieces: Record<string, unknown>[] }[];
  };
  spec.primitives[0]?.pieces.push({
    id: "lig",
    label: "Ligament",
    material: "fiber",
    shape: "band",
    from: [50, 50],
    to: [89, 58],
    width: 2,
    ...band,
  });
  return spec as unknown as SceneSpec;
}

describe("verifyScene with a band left behind as the joint turns", () => {
  it("fails softly, naming the band and the fields that fasten its ends", () => {
    const checked = verifyScene(bandedArm(), FIRST);
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.soft).toBe(true);
    expect(checked.errors).toHaveLength(1);
    expect(checked.errors[0]).toMatch(
      /^display stranded: arm\.lig end off the pieces they hold; set fromJoint and toJoint/,
    );
  });

  it("accepts the same figure once the band end is fastened to the joint of the rod it rests on", () => {
    expect(verifyScene(bandedArm({ toJoint: "elbow" }), FIRST).ok).toBe(true);
  });
});
