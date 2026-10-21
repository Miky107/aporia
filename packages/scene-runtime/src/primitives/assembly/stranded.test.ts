import { describe, expect, it } from "vitest";
import type { Props } from "../../props/read.js";
import { parseAssembly } from "./model.js";
import { strandedBands } from "./stranded.js";

type Json = Record<string, unknown>;

/** Two bones that meet at a hinge, with one ligament drawn from the upper bone to the lower one. */
const knee = (band: Json, extra: Json[] = []): Props => ({
  type: "assembly",
  id: "knee",
  pieces: [
    {
      id: "femur",
      label: "Femur",
      material: "bone",
      shape: "capsule",
      from: [50, 0],
      to: [50, 54],
      width: 12,
    },
    {
      id: "tibia",
      label: "Tibia",
      material: "bone",
      shape: "capsule",
      from: [50, 58],
      to: [50, 99],
      width: 10,
      joint: "hinge",
    },
    {
      id: "lig",
      label: "Ligament",
      material: "fiber",
      shape: "band",
      from: [47, 30],
      to: [47, 80],
      width: 2,
      ...band,
    },
    ...extra,
  ],
  joints: [{ id: "hinge", kind: "rotate", value: "$angle", pivot: [50, 56], min: 0, max: 120 }],
});

const stranded = (props: Props): string[] => strandedBands(parseAssembly(props));

/** A band end this far (box units) off the tibia's side: past what the runtime fastens to a bone by itself. */
const OFF = [41, 80];

describe("strandedBands: a band whose end comes to rest on nothing", () => {
  it("lets pass an end the runtime fastens to the bone it lies on, and one the composer fastens", () => {
    expect(stranded(knee({}))).toEqual([]);
    expect(stranded(knee({ to: OFF, toJoint: "hinge" }))).toEqual([]);
  });

  it("names a band left standing where its bone was, because the end lay too far off the bone to be fastened", () => {
    expect(stranded(knee({ to: OFF }))).toEqual(["lig"]);
  });

  it("carries both ends of a band with the joint it is set on", () => {
    const belly = { from: [41, 70], to: OFF };
    expect(stranded(knee({ ...belly, joint: "hinge" }))).toEqual([]);
    expect(stranded(knee(belly))).toEqual(["lig"]);
  });

  it("names a band drawn off the pieces from the start", () => {
    expect(stranded(knee({ from: [10, 30] }))).toEqual(["lig"]);
  });

  it("names every such band and none of the others", () => {
    const cord = {
      id: "cord",
      label: "Cord",
      material: "fiber",
      shape: "band",
      from: [53, 20],
      to: [41, 85],
      width: 2,
    };
    const strap = { ...cord, id: "strap", label: "Strap", toJoint: "hinge" };
    expect(stranded(knee({}, [cord, strap]))).toEqual(["cord"]);
  });

  it("forgives an end drawn a little off its piece that stays as far as it was", () => {
    expect(stranded(knee({ from: [38, 24] }))).toEqual([]);
  });
});

describe("strandedBands: when there is nothing to judge", () => {
  it("says nothing for an assembly without bands, or without a solid piece to rest on", () => {
    const bare = knee({});
    const solids = (bare["pieces"] as Json[]).filter((p) => p["shape"] !== "band");
    expect(stranded({ ...bare, pieces: solids })).toEqual([]);
    const ghost = (bare["pieces"] as Json[]).map((p) =>
      p["shape"] === "band" ? p : { ...p, ghost: true },
    );
    expect(stranded({ ...bare, pieces: ghost })).toEqual([]);
  });

  it("says nothing of a figure whose joints have no limits to sweep and that stays as drawn", () => {
    const fixed = knee({});
    const joints = (fixed["joints"] as Json[]).map((j) => ({
      ...j,
      min: undefined,
      max: undefined,
    }));
    expect(stranded({ ...fixed, joints })).toEqual([]);
  });
});
