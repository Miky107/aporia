import type { PrimitiveDef } from "../types.js";
import { deriveCallouts } from "./derive.js";
import { describeCallouts } from "./describe.js";
import { renderCallouts } from "./render.js";

/** Annotations: drawn after the primitives they point into, whose placement they read. */
export const callouts: PrimitiveDef = {
  phase: 3,
  render: renderCallouts,
  derive: deriveCallouts,
  describe: describeCallouts,
};
