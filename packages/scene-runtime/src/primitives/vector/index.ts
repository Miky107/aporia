import type { PrimitiveDef } from "../types.js";
import { describeVector } from "./describe.js";
import { deriveVector } from "./derive.js";
import { renderVector } from "./render.js";

/** Vector with origin and components. Phase 1: a mark, like segment. */
export const vector: PrimitiveDef = {
  phase: 1,
  render: renderVector,
  derive: deriveVector,
  describe: describeVector,
};
