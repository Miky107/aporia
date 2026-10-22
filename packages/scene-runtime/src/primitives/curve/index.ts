import type { PrimitiveDef } from "../types.js";
import { deriveCurve } from "./derive.js";
import { describeCurve } from "./describe.js";
import { renderCurve } from "./render.js";

export const curve: PrimitiveDef = {
  phase: 1,
  render: renderCurve,
  derive: deriveCurve,
  describe: describeCurve,
};
