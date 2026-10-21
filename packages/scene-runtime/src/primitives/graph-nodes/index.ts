import type { PrimitiveDef } from "../types.js";
import { describeGraphNodes } from "./describe.js";
import { deriveGraphNodes } from "./derive.js";
import { renderGraphNodes } from "./render.js";

export const graphNodes: PrimitiveDef = {
  phase: 2,
  render: renderGraphNodes,
  derive: deriveGraphNodes,
  describe: describeGraphNodes,
};
