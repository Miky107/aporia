import { formatNumber } from "../../format/number.js";
import { requireFrame } from "../../frame/index.js";
import { asBoolean, asString, oneOf, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { color, type Tone } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { drawable, geometryOf, orientOf, rectOf, type BarGeometry } from "./geometry.js";
import { namesOf, valuesOf } from "./labels.js";
import { barsOf, type Bar } from "./rows.js";

/** One bar, clipped to the plot with the primitive's clip and motion attributes; a value a log axis cannot place draws nothing. */
function barNode(
  bar: Bar,
  index: number,
  geometry: BarGeometry,
  base: { tone: Tone; ctx: RenderCtx },
): VNode {
  const { ctx } = base;
  const rect = drawable(geometry.axis, bar.value)
    ? [
        h("rect", {
          ...rectOf(geometry, index, bar.value),
          fill: color(bar.tone ?? base.tone),
          ...ctx.clip,
          ...ctx.motion,
        }),
      ]
    : [];
  return h("g", { "data-key": `bar${String(index)}` }, [
    h("title", {}, [`${bar.label}: ${formatNumber(bar.value, ctx.locale)}`]),
    ...rect,
  ]);
}

/**
 * O(n) Bars on the axes frame: equal category slots along x (vertical) or y (horizontal), lengths from the other axis,
 * growing from zero (or the low end of a log axis). Category names replace the numeric ticks of their axis;
 * `values` prints each value at the end of its bar.
 */
export function renderBar(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "bar");
  const bars = barsOf(props, ctx);
  const geometry = geometryOf(frame, orientOf(props), bars.length);
  const base = {
    tone: oneOf<Tone>(props["tone"], ["ink", "accent", "tension", "muted"], "ink"),
    ctx,
  };
  const id = asString(props["id"], "bar");
  const values = asBoolean(props["values"], false) ? valuesOf(bars, geometry, ctx.locale) : [];
  return [
    h("g", { "data-key": id, "data-primitive": "bar", "data-id": id }, [
      ...bars.map((bar, i) => barNode(bar, i, geometry, base)),
      h("g", { "data-key": `${id}-labels` }, [...namesOf(bars, geometry, frame), ...values]),
    ]),
  ];
}
