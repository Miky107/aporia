import type { Derived, PrimitiveDef } from "../types.js";
import { describeNumberLine } from "./describe.js";
import { renderNumberLine } from "./render.js";

/** Phase 0: a frame, drawn before the points, intervals and vectors that sit on it. The contract derives nothing. */
export const numberLine: PrimitiveDef = {
  phase: 0,
  render: renderNumberLine,
  derive: (): Derived => ({}),
  describe: describeNumberLine,
};
