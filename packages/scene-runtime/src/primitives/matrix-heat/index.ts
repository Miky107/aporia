import type { PrimitiveDef } from "../types.js";
import { deriveMatrixHeat } from "./derive.js";
import { describeMatrixHeat } from "./describe.js";
import { renderMatrixHeat } from "./render.js";

/** Phase 1: cells drawn over the grid frame, which is phase 0. */
export const matrixHeat: PrimitiveDef = {
  phase: 1,
  render: renderMatrixHeat,
  derive: deriveMatrixHeat,
  describe: describeMatrixHeat,
};
