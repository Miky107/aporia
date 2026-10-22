import { message } from "../../a11y/template.js";
import { formatNumber } from "../../format/number.js";
import { hiddenOf, templateOf } from "../../i18n/locale.js";
import { asString, type Props } from "../../props/read.js";
import { derivedNumber } from "../shared/value.js";
import type { Derived, RenderCtx } from "../types.js";

/** O(1) The truth the prediction is compared with, as the hidden mark while derived values are masked. */
const truthText = (truth: number, ctx: RenderCtx): string =>
  ctx.masked ? hiddenOf(ctx.locale) : formatNumber(truth, ctx.locale);

export function describePrediction(props: Props, derived: Derived, ctx: RenderCtx): string {
  const compareTo = asString(props["compareTo"], templateOf(ctx.locale, "word.theFigure"));
  const truth = derivedNumber(derived, "truth");
  return message(
    "describe.prediction-overlay",
    {
      value: props["value"] ?? templateOf(ctx.locale, "word.drawn"),
      compareTo: Number.isNaN(truth) ? compareTo : `${compareTo} (${truthText(truth, ctx)})`,
      derived,
    },
    ctx.locale,
  );
}
