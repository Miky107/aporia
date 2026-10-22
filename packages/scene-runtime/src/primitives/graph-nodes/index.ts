import { hostBand, structureCtx } from "../callouts/column.js";
import { asString } from "../../props/read.js";
import type { PrimitiveDef } from "../types.js";
import { describeGraphNodes } from "./describe.js";
import { deriveGraphNodes } from "./derive.js";
import { renderGraphNodes } from "./render.js";

export const graphNodes: PrimitiveDef = {
  phase: 2,
  render: (props, ctx) =>
    renderGraphNodes(props, structureCtx(props, ctx), hostBand(asString(props["id"], ""), ctx) > 0),
  derive: deriveGraphNodes,
  describe: describeGraphNodes,
};
