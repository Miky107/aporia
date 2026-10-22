import type { PrimitiveDef } from "../types.js";
import { deriveAxes } from "./derive.js";
import { describeAxes } from "./describe.js";
import { renderAxes } from "./render.js";

export const axes: PrimitiveDef = {
  phase: 0,
  render: renderAxes,
  derive: deriveAxes,
  describe: describeAxes,
};
