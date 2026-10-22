import type { PrimitiveDef } from "../types.js";
import { deriveCode } from "./derive.js";
import { describeCode } from "./describe.js";
import { renderCode } from "./render.js";

export const code: PrimitiveDef = {
  phase: 2,
  render: renderCode,
  derive: deriveCode,
  describe: describeCode,
};
