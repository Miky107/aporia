import type { PrimitiveDef } from "../types.js";
import { deriveGrid } from "./derive.js";
import { describeGrid } from "./describe.js";
import { renderGrid } from "./render.js";

/** Phase 0: a self-framed lattice, drawn with the frames so the marks of later phases sit on it. */
export const grid: PrimitiveDef = {
  phase: 0,
  render: renderGrid,
  derive: deriveGrid,
  describe: describeGrid,
};
