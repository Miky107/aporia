import { message } from "../../a11y/template.js";
import { requireFrame } from "../../frame/index.js";
import type { RenderCtx } from "../types.js";

export function describeAxes(_props: unknown, _derived: unknown, ctx: RenderCtx): string {
  const { x, y } = requireFrame(ctx.frame, "axes");
  return message(
    "describe.axes",
    {
      x: { label: x.label ?? "x", range: x.range },
      y: { label: y.label ?? "y", range: y.range },
    },
    ctx.locale,
  );
}
