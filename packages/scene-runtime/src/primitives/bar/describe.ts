import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { barsOf, largestOf } from "./rows.js";

/** O(n) sentence from the catalog template: the bar count and the largest bar. */
export function describeBar(props: Props, _derived: Derived, ctx: RenderCtx): string {
  const bars = barsOf(props, ctx);
  const largest = largestOf(bars);
  const max = largest === undefined ? undefined : { x: largest.label, y: largest.value };
  return fillDescribe(PRIMITIVES.bar.a11y.describe, { data: bars, max }, ctx.lang);
}
