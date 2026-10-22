import type { PrimitiveDef } from "../types.js";
import { derivePoint } from "./derive.js";
import { describePoint } from "./describe.js";
import { renderPoint } from "./render.js";

export const point: PrimitiveDef = {
  phase: 1,
  render: renderPoint,
  derive: derivePoint,
  describe: describePoint,
};
