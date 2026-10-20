import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import { formatNumber } from "../../format/number.js";
import { messagesOf } from "../../i18n/messages.js";
import { asString, type Props } from "../../props/read.js";
import { derivedNumber } from "../shared/value.js";
import type { Derived, RenderCtx } from "../types.js";

export function describePrediction(props: Props, derived: Derived, ctx: RenderCtx): string {
  const words = messagesOf(ctx.lang);
  const compareTo = asString(props["compareTo"], words.theFigure);
  const truth = derivedNumber(derived, "truth");
  return fillDescribe(
    PRIMITIVES["prediction-overlay"].a11y.describe,
    {
      value: props["value"] ?? words.drawn,
      compareTo: Number.isNaN(truth) ? compareTo : `${compareTo} (${formatNumber(truth, ctx.lang)})`,
      derived,
    },
    ctx.lang,
  );
}
