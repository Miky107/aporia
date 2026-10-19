import type { PrimitiveDef } from "../types.js";
import { deriveReadout } from "./derive.js";
import { describeReadout } from "./describe.js";
import { renderReadout } from "./render.js";

export const labelReadout: PrimitiveDef = {
  phase: 3,
  live: true,
  render: renderReadout,
  derive: deriveReadout,
  describe: describeReadout,
};
