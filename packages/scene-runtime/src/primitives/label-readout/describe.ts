import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import { formatNumber } from "../../format/number.js";
import { messagesOf } from "../../i18n/messages.js";
import { asNumber, asString, type Props } from "../../props/read.js";
import { derivedNumber } from "../shared/value.js";
import type { Derived, RenderCtx } from "../types.js";

export const readoutValueText = (props: Props, derived: Derived, ctx: RenderCtx): string =>
  formatNumber(derivedNumber(derived, "value"), ctx.lang, asNumber(props["precision"], 3));

export function describeReadout(props: Props, derived: Derived, ctx: RenderCtx): string {
  return fillDescribe(
    PRIMITIVES["label-readout"].a11y.describe,
    {
      label: asString(props["label"], messagesOf(ctx.lang).value),
      value: readoutValueText(props, derived, ctx),
      unit: asString(props["unit"], ""),
    },
    ctx.lang,
  ).trim();
}
