import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { areaSpec } from "./compute.js";

export function describeArea(props: Props, derived: Derived, ctx: RenderCtx): string {
  const spec = areaSpec(props, ctx);
  return message(
    "describe.area",
    {
      under: props["under"],
      interval: spec.interval,
      n: spec.n === 0 ? undefined : spec.n,
      derived,
    },
    ctx.locale,
  );
}
