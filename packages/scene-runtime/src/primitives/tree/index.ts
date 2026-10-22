import { structureCtx } from "../callouts/column.js";
import type { PrimitiveDef } from "../types.js";
import { deriveTree } from "./derive.js";
import { describeTree } from "./describe.js";
import { renderTree } from "./render.js";

/** Phase 2: a self-framed structure, drawn after the marks and before the annotations (as the timeline). */
export const tree: PrimitiveDef = {
  phase: 2,
  render: (props, ctx) => renderTree(props, structureCtx(props, ctx)),
  derive: deriveTree,
  describe: describeTree,
};
