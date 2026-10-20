import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import { domainOf, requireFrame } from "../../frame/index.js";
import { messagesOf } from "../../i18n/messages.js";
import { asString, type Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { trendOf } from "./derive.js";
import { curveSamples } from "./sample.js";

export function describeCurve(props: Props, derived: Derived, ctx: RenderCtx): string {
  const words = messagesOf(ctx.lang);
  const of = asString(props["of"], "model");
  return fillDescribe(
    PRIMITIVES.curve.a11y.describe,
    {
      of: of === "model" ? (ctx.model.expr ?? words.ofModel) : of,
      trend: words.trend[trendOf(curveSamples(props, ctx))],
      domain: domainOf(props, requireFrame(ctx.frame, "curve")),
      derived,
    },
    ctx.lang,
  );
}
