import type { PrimitiveDef } from "../types.js";
import { deriveSegment } from "./derive.js";
import { describeSegment } from "./describe.js";
import { renderSegment } from "./render.js";

export const segment: PrimitiveDef = {
  phase: 1,
  render: renderSegment,
  derive: deriveSegment,
  describe: describeSegment,
};
