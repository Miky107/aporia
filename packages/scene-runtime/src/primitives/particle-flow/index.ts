import type { PrimitiveDef } from "../types.js";
import { deriveParticleFlow } from "./derive.js";
import { describeParticleFlow } from "./describe.js";
import { renderParticleFlow } from "./render.js";

/** Phase 1: a mark drawn over the axes, before the structures and annotations that read derived values. */
export const particleFlow: PrimitiveDef = {
  phase: 1,
  render: renderParticleFlow,
  derive: deriveParticleFlow,
  describe: describeParticleFlow,
};
