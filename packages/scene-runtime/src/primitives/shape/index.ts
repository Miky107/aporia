import type { PrimitiveDef } from "../types.js";
import { deriveShape } from "./derive.js";
import { describeShape } from "./describe.js";
import { renderShape } from "./render.js";

/** Phase 1: a mark drawn over the axes, before the structures and annotations that read its derived area. */
export const shape: PrimitiveDef = {
  phase: 1,
  render: renderShape,
  derive: deriveShape,
  describe: describeShape,
};
