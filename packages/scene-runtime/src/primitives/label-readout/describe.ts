import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import { formatReadout } from "../../format/number.js";
import { messagesOf } from "../../i18n/messages.js";
import { asNumber, asString, type Props } from "../../props/read.js";
import { derivedNumber } from "../shared/value.js";
import type { Derived, RenderCtx } from "../types.js";

/** O(1) The unit a readout prints; "1" is the expression language's mark for a pure number, so it prints nothing. */
export const readoutUnit = (props: Props): string => {
  const unit = asString(props["unit"], "").trim();
  return unit === "1" ? "" : unit;
};

export const readoutValueText = (props: Props, derived: Derived, ctx: RenderCtx): string =>
  formatReadout(derivedNumber(derived, "value"), ctx.lang, asNumber(props["precision"], 2));

export function describeReadout(props: Props, derived: Derived, ctx: RenderCtx): string {
  return fillDescribe(
    PRIMITIVES["label-readout"].a11y.describe,
    {
      label: asString(props["label"], messagesOf(ctx.lang).value),
      value: readoutValueText(props, derived, ctx),
      unit: readoutUnit(props),
    },
    ctx.lang,
  ).trim();
}
