import type { PrimitiveDef } from "../types.js";
import { deriveScatter } from "./derive.js";
import { describeScatter } from "./describe.js";
import { renderScatter } from "./render.js";

/** Phase 1: a mark drawn over the axes, with its count and slope derived from the points. */
export const scatter: PrimitiveDef = {
  phase: 1,
  render: renderScatter,
  derive: deriveScatter,
  describe: describeScatter,
};
