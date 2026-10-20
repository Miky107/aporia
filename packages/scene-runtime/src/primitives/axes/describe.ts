import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import { requireFrame } from "../../frame/index.js";
import type { RenderCtx } from "../types.js";

export function describeAxes(_props: unknown, _derived: unknown, ctx: RenderCtx): string {
  const { x, y } = requireFrame(ctx.frame, "axes");
  return fillDescribe(
    PRIMITIVES.axes.a11y.describe,
    {
      x: { label: x.label ?? "x", range: x.range },
      y: { label: y.label ?? "y", range: y.range },
    },
    ctx.lang,
  );
}
