import { message } from "../../a11y/template.js";
import { formatReadout } from "../../format/number.js";
import { hiddenOf, templateOf } from "../../i18n/locale.js";
import { asNumber, asString, type Props } from "../../props/read.js";
import { isDerivedRef } from "../shared/value.js";
import type { Derived, RenderCtx } from "../types.js";
import { joinLabel, withUnit } from "./text.js";

/** O(1) The unit a readout prints; "1" is the expression language's mark for a pure number, so it prints nothing. */
export const readoutUnit = (props: Props): string => {
  const unit = asString(props["unit"], "").trim();
  return unit === "1" ? "" : unit;
};

/** O(1) True while the readout would print another primitive's derived value before the person has predicted. */
const hidden = (props: Props, ctx: RenderCtx): boolean =>
  ctx.masked && isDerivedRef(props["value"]);

/** O(1) The value as printed: the hidden mark for a derived value that is still masked, a text value as it is. */
export function readoutValueText(props: Props, derived: Derived, ctx: RenderCtx): string {
  if (hidden(props, ctx)) return hiddenOf(ctx.locale);
  const value = derived["value"];
  if (typeof value === "string") return value;
  const number = typeof value === "number" ? value : Number.NaN;
  return formatReadout(number, ctx.locale, asNumber(props["precision"], 2));
}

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

/** O(1) True when the printed digits show the value exactly (a text, a hidden or an integer value always does). */
function exact(props: Props, derived: Derived, ctx: RenderCtx): boolean {
  const value = derived["value"];
  if (typeof value !== "number" || hidden(props, ctx)) return true;
  const digits = Math.min(Math.max(Math.round(asNumber(props["precision"], 2)), 0), 6);
  return (
    !Number.isFinite(value) || Number.isInteger(value) || Number(value.toFixed(digits)) === value
  );
}

/**
 * O(1) The compact chip text a host lists (`flexion ≈ 30.25°`): `≈` when the printed digits rounded the value, `=` when
 * they show it exactly; a text value reads `phase: cruise`.
 */
export function readoutChip(props: Props, derived: Derived, ctx: RenderCtx): string {
  const label = asString(props["label"], templateOf(ctx.locale, "word.value"));
  const value = withUnit(readoutValueText(props, derived, ctx), readoutUnit(props));
  if (typeof derived["value"] === "string") return joinLabel(label, value);
  return `${label} ${exact(props, derived, ctx) ? "=" : "≈"} ${value}`;
}
