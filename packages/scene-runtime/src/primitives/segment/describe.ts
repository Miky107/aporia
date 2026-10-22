import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { spokenPoint } from "../shared/value.js";

export function describeSegment(props: Props, derived: Derived, ctx: RenderCtx): string {
  return message(
    "describe.segment",
    {
      from: spokenPoint(props["from"], ctx),
      to: spokenPoint(props["to"], ctx),
      derived,
    },
    ctx.locale,
  );
}
