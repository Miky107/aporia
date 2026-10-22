import { PRIMITIVES, type PrimitiveType } from "../../../generated/primitives.js";
import type { SceneSpec } from "../../contracts.js";

type Primitive = SceneSpec["primitives"][number];

/** O(1) The contract's first example of a primitive type, as an instance. */
export function exampleOf(type: PrimitiveType): Primitive {
  const example = PRIMITIVES[type].example;
  if (!example) throw new Error(`the ${type} contract has no example`);
  return example as Primitive;
}

/** Callouts into the illustration, code and space3d examples: an anchor, a part, a line, a span and an object. */
const NOTES: Primitive = {
  type: "callouts",
  id: "notes",
  items: [
    { n: 1, target: "hinge.closer_a", label: "Closer mount" },
    { n: 2, target: "hinge.door", label: "Leaf", state: "$angle > 45 ? 'open' : 'closing'" },
    { n: 3, target: "bs.L3", label: "Loop" },
    { n: 4, target: "bs.middle", label: "Midpoint" },
    { n: 5, target: "s3.tibia", label: "Tibia" },
    { n: 6, target: "sim", label: "Simulation" },
  ],
};

/** A version 2 figure with every primitive the 2D engine added, valid under all rules. */
export const figureSpec: SceneSpec = {
  version: "2",
  model: {
    kind: "custom",
    params: {
      angle: { init: 0, range: [0, 90], step: 1 },
      flexion: { init: 10, range: [0, 120], step: 1 },
      force: { init: 1, range: [0, 5], step: 0.5 },
      step: { init: 1, range: [1, 9], step: 1 },
    },
    checks: [{ invariant: "$angle >= 0" }],
  },
  primitives: [
    exampleOf("illustration"),
    exampleOf("code"),
    exampleOf("space3d"),
    exampleOf("sandbox"),
    NOTES,
  ],
};

/** `figureSpec` with one primitive changed by `edit`. */
export function editing(id: string, edit: (p: Primitive) => Record<string, unknown>): SceneSpec {
  return {
    ...figureSpec,
    primitives: figureSpec.primitives.map((p) => (p.id === id ? (edit(p) as Primitive) : p)),
  };
}

/** One failing spec per figure rule. */
export const FAILING_FIGURES: Readonly<Record<string, SceneSpec>> = {
  "illustration-rig-resolves": editing("hinge", (p) => ({
    ...p,
    anchors: [{ id: "a", part: "ghost", at: [0, 0] }],
    links: [],
  })),
  "illustration-within-limits": editing("hinge", (p) => ({
    ...p,
    parts: [...(p["parts"] as unknown[]), { id: "scribble", el: "path", d: "M0 0 L9 9 url(#x)" }],
  })),
  "callout-targets-resolve": editing("notes", (p) => ({
    ...p,
    items: [{ n: 1, target: "hinge.nowhere", label: "Lost" }],
  })),
  "code-lines-in-range": editing("bs", (p) => ({ ...p, spans: [{ id: "far", line: 99 }] })),
  "sandbox-runnable": editing("sim", (p) => ({ ...p, fallback: "  " })),
  "space3d-objects-valid": editing("s3", (p) => ({
    ...p,
    objects: [
      { id: "a", shape: "box" },
      { id: "a", shape: "sphere" },
    ],
  })),
};
