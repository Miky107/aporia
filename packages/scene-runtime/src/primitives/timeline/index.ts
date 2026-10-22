import { structureCtx } from "../callouts/column.js";
import type { PrimitiveDef } from "../types.js";
import { deriveTimeline } from "./derive.js";
import { describeTimeline } from "./describe.js";
import { renderTimeline } from "./render.js";

export const timeline: PrimitiveDef = {
  phase: 2,
  render: (props, ctx) => renderTimeline(props, structureCtx(props, ctx)),
  derive: deriveTimeline,
  describe: describeTimeline,
};
