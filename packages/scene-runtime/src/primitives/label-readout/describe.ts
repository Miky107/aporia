import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import { formatNumber } from "../../format/number.js";
import { asNumber, asString, type Props } from "../../props/read.js";
import type { Derived } from "../types.js";

export const readoutValueText = (props: Props, derived: Derived): string =>
  formatNumber(derived["value"] ?? Number.NaN, asNumber(props["precision"], 3));

export function describeReadout(props: Props, derived: Derived): string {
  return fillDescribe(PRIMITIVES["label-readout"].a11y.describe, {
    label: asString(props["label"], "valor"),
    value: readoutValueText(props, derived),
    unit: asString(props["unit"], ""),
  }).trim();
}
