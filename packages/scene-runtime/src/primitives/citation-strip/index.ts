import type { PrimitiveDef } from "../types.js";
import { deriveCitationStrip } from "./derive.js";
import { describeCitationStrip } from "./describe.js";
import { renderCitationStrip } from "./render.js";

export const citationStrip: PrimitiveDef = {
  phase: 2,
  render: renderCitationStrip,
  derive: deriveCitationStrip,
  describe: describeCitationStrip,
};
