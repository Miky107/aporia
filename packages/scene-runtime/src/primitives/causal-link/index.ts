import type { PrimitiveDef } from "../types.js";
import { deriveCausalLink } from "./derive.js";
import { describeCausalLink } from "./describe.js";
import { renderCausalLink } from "./render.js";

export const causalLink: PrimitiveDef = {
  phase: 2,
  render: renderCausalLink,
  derive: deriveCausalLink,
  describe: describeCausalLink,
};
