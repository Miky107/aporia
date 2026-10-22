import { structureCtx } from "../callouts/column.js";
import type { PrimitiveDef } from "../types.js";
import { describeStateMachine } from "./describe.js";
import { deriveStateMachine } from "./derive.js";
import { renderStateMachine } from "./render.js";

export const stateMachine: PrimitiveDef = {
  phase: 2,
  render: (props, ctx) => renderStateMachine(props, structureCtx(props, ctx)),
  derive: deriveStateMachine,
  describe: describeStateMachine,
};
