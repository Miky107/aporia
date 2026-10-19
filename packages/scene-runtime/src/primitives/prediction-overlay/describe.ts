import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import { formatNumber } from "../../format/number.js";
import { asString, type Props } from "../../props/read.js";
import type { Derived } from "../types.js";

export function describePrediction(props: Props, derived: Derived): string {
  const compareTo = asString(props["compareTo"], "la figura");
  const truth = derived["truth"];
  return fillDescribe(PRIMITIVES["prediction-overlay"].a11y.describe, {
    value: props["value"] ?? "dibujada",
    compareTo: truth === undefined || Number.isNaN(truth) ? compareTo : `${compareTo} (${formatNumber(truth)})`,
    derived,
  });
}
