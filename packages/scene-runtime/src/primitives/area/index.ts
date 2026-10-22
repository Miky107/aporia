import type { PrimitiveDef } from "../types.js";
import { deriveArea } from "./derive.js";
import { describeArea } from "./describe.js";
import { renderArea } from "./render.js";

export const area: PrimitiveDef = {
  phase: 1,
  render: renderArea,
  derive: deriveArea,
  describe: describeArea,
};
