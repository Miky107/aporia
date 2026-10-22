import { message } from "../../a11y/template.js";
import { formatReadout } from "../../format/number.js";
import { hiddenOf, templateOf } from "../../i18n/locale.js";
import { asNumber, asString, type Props } from "../../props/read.js";
import { derivedNumber, isDerivedRef } from "../shared/value.js";
import type { Derived, RenderCtx } from "../types.js";

/** O(1) The unit a readout prints; "1" is the expression language's mark for a pure number, so it prints nothing. */
export const readoutUnit = (props: Props): string => {
  const unit = asString(props["unit"], "").trim();
  return unit === "1" ? "" : unit;
};

/** O(1) True while the readout would print another primitive's derived value before the person has predicted. */
const hidden = (props: Props, ctx: RenderCtx): boolean =>
  ctx.masked && isDerivedRef(props["value"]);

/** O(1) The value as printed: the hidden mark for a derived value that is still masked. */
export const readoutValueText = (props: Props, derived: Derived, ctx: RenderCtx): string =>
  hidden(props, ctx)
    ? hiddenOf(ctx.locale)
    : formatReadout(derivedNumber(derived, "value"), ctx.locale, asNumber(props["precision"], 2));

export function describeReadout(props: Props, derived: Derived, ctx: RenderCtx): string {
  return message(
    "describe.label-readout",
    {
      label: asString(props["label"], templateOf(ctx.locale, "word.value")),
      value: readoutValueText(props, derived, ctx),
      unit: readoutUnit(props),
    },
    ctx.locale,
  ).trim();
}

/**
 * O(1) The compact chip a host lists under the figure (`flexion ≈ 30.25 °`): `≈` when the printed digits rounded the
 * value, `=` when they show it exactly.
 */
export function readoutChip(props: Props, derived: Derived, ctx: RenderCtx): string {
  const value = derivedNumber(derived, "value");
  const digits = Math.min(Math.max(Math.round(asNumber(props["precision"], 2)), 0), 6);
  const exact =
    hidden(props, ctx) ||
    !Number.isFinite(value) ||
    Number.isInteger(value) ||
    Number(value.toFixed(digits)) === value;
  const unit = readoutUnit(props);
  const label = asString(props["label"], templateOf(ctx.locale, "word.value"));
  return `${label} ${exact ? "=" : "≈"} ${readoutValueText(props, derived, ctx)}${unit === "" ? "" : ` ${unit}`}`;
}
