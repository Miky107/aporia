import { structureCtx } from "../callouts/column.js";
import type { PrimitiveDef } from "../types.js";
import { deriveArgumentMap } from "./derive.js";
import { describeArgumentMap } from "./describe.js";
import { renderArgumentMap } from "./render.js";

export const argumentMap: PrimitiveDef = {
  phase: 2,
  render: (props, ctx) => renderArgumentMap(props, structureCtx(props, ctx)),
  derive: deriveArgumentMap,
  describe: describeArgumentMap,
};
