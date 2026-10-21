import type { PrimitiveDef } from "../types.js";
import { describeStateMachine } from "./describe.js";
import { deriveStateMachine } from "./derive.js";
import { renderStateMachine } from "./render.js";

export const stateMachine: PrimitiveDef = {
  phase: 2,
  render: renderStateMachine,
  derive: deriveStateMachine,
  describe: describeStateMachine,
};
