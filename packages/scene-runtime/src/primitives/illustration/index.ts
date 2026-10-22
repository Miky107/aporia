import type { PrimitiveDef } from "../types.js";
import { deriveIllustration } from "./derive.js";
import { describeIllustration } from "./describe.js";
import { renderIllustration } from "./render.js";

export const illustration: PrimitiveDef = {
  phase: 2,
  render: renderIllustration,
  derive: deriveIllustration,
  describe: describeIllustration,
};
