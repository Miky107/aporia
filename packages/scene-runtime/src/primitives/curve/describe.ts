import { message } from "../../a11y/template.js";
import { domainOf, requireFrame } from "../../frame/index.js";
import { templateOf } from "../../i18n/locale.js";
import { asString, type Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { trendOf } from "./derive.js";
import { curveSamples } from "./sample.js";

export function describeCurve(props: Props, derived: Derived, ctx: RenderCtx): string {
  const of = asString(props["of"], "model");
  return message(
    "describe.curve",
    {
      of: of === "model" ? (ctx.model.expr ?? templateOf(ctx.locale, "model.itself")) : of,
      trend: templateOf(ctx.locale, `trend.${trendOf(curveSamples(props, ctx))}`),
      domain: domainOf(props, requireFrame(ctx.frame, "curve")),
      derived,
    },
    ctx.locale,
  );
}
