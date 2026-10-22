import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import { externalPlaceholder } from "../shared/external.js";
import { recordsOf } from "../shared/records.js";
import type { Derived, PrimitiveDef, RenderCtx } from "../types.js";

const describeSandbox = (props: Props, derived: Derived, ctx: RenderCtx): string =>
  message(
    "describe.sandbox",
    { ...props, readouts: recordsOf(props["readouts"]), derived },
    ctx.locale,
  );

/** Sandboxed code: the runtime reserves its box and the host runs the code there (or its `fallback`). */
export const sandbox: PrimitiveDef = {
  phase: 2,
  render: (props, ctx) => externalPlaceholder("sandbox", props, ctx),
  derive: () => ({}),
  describe: describeSandbox,
};
