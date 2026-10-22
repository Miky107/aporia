import { structureCtx } from "../callouts/column.js";
import type { PrimitiveDef } from "../types.js";
import { deriveTextFrame } from "./derive.js";
import { describeTextFrame } from "./describe.js";
import { renderTextFrame } from "./render.js";

export const textFrame: PrimitiveDef = {
  phase: 2,
  render: (props, ctx) => renderTextFrame(props, structureCtx(props, ctx)),
  derive: deriveTextFrame,
  describe: describeTextFrame,
};
