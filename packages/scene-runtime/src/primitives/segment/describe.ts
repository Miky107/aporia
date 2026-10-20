import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { resolvePoint } from "../shared/value.js";

export function describeSegment(props: Props, derived: Derived, ctx: RenderCtx): string {
  return fillDescribe(
    PRIMITIVES.segment.a11y.describe,
    {
      from: resolvePoint(props["from"], ctx),
      to: resolvePoint(props["to"], ctx),
      derived,
    },
    ctx.lang,
  );
}
