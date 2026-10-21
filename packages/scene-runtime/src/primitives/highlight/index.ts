import type { PrimitiveDef } from "../types.js";
import { describeHighlight } from "./describe.js";
import { deriveHighlight } from "./derive.js";
import { renderHighlight } from "./render.js";

/** Emphasis on a primitive, a span or an interval. Phase 3: an annotation, painted after the marks it points at. */
export const highlight: PrimitiveDef = {
  phase: 3,
  render: renderHighlight,
  derive: deriveHighlight,
  describe: describeHighlight,
};
