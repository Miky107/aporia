import { asString } from "../../props/read.js";
import { externalPlaceholder } from "../shared/external.js";
import type { PrimitiveDef } from "../types.js";
/** The host mounts the shared stage kernel; the base runtime reserves its region. */
export const stage: PrimitiveDef = {
  phase: 2,
  render: (props, ctx) => externalPlaceholder("stage", props, ctx),
  derive: () => ({}),
  describe: (props) => asString(props["caption"], asString(props["fallback"], "")),
};
