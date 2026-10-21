import type { PrimitiveDef } from "../types.js";
import { deriveBar } from "./derive.js";
import { describeBar } from "./describe.js";
import { renderBar } from "./render.js";

/** Phase 1: marks drawn over the axes, before the self-framed structures and annotations that read them. */
export const bar: PrimitiveDef = {
  phase: 1,
  render: renderBar,
  derive: deriveBar,
  describe: describeBar,
};
