import type { PrimitiveDef } from "../types.js";
import { deriveArgumentMap } from "./derive.js";
import { describeArgumentMap } from "./describe.js";
import { renderArgumentMap } from "./render.js";

export const argumentMap: PrimitiveDef = {
  phase: 2,
  render: renderArgumentMap,
  derive: deriveArgumentMap,
  describe: describeArgumentMap,
};
