import { formatNumber } from "../../format/number.js";
import type { Locale } from "../../i18n/locale.js";
import { requireFrame, type Frame } from "../../frame/index.js";
import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { charsFitting, ellipsize } from "../shared/ellipsis.js";
import { monoText } from "../shared/text.js";
import { toneColor } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { barsOf, type Bar } from "./rows.js";

/** Share of a category slot that the bar fills; the rest is the gap between bars. */
const BAR_SHARE = 0.6;
/** Advance of the 10.5px monospace category labels. */
const CHAR_W = 6.3;
const LABEL_GAP = 4;
/** Category labels sit under the plot, below the baseline of the axis. */
const LABEL_DY = 16;

interface Scene {
  readonly frame: Frame;
  readonly slot: number;
  /** Pixel row of value 0, clamped into the plot. */
  readonly baseline: number;
  readonly fill: string;
  readonly locale: Locale;
  readonly ctx: RenderCtx;
}

const clamp = (value: number, lo: number, hi: number): number => Math.min(Math.max(value, lo), hi);

/** One bar, clipped to the plot with the primitive's clip and motion attributes. */
function barNode(bar: Bar, index: number, scene: Scene): VNode {
  const { frame, slot, baseline, fill, locale, ctx } = scene;
  const center = frame.plot.left + (index + 0.5) * slot;
  const top = frame.py(bar.value);
  const width = Math.max(slot * BAR_SHARE, 1);
  return h("g", { "data-key": `bar${String(index)}` }, [
    h("title", {}, [`${bar.label}: ${formatNumber(bar.value, locale)}`]),
    h("rect", {
      x: center - width / 2,
      y: Math.min(top, baseline),
      width,
      height: Math.abs(top - baseline),
      fill,
      ...ctx.clip,
      ...ctx.motion,
    }),
  ]);
}

/** The category label under one bar. Not clipped: it sits below the plot, where the clip would cut it. */
function labelNode(bar: Bar, index: number, scene: Scene): VNode[] {
  const { frame, slot } = scene;
  const center = frame.plot.left + (index + 0.5) * slot;
  const label = ellipsize(bar.label, charsFitting(slot - LABEL_GAP, CHAR_W));
  return label === ""
    ? []
    : [monoText({ x: center, y: frame.plot.bottom + LABEL_DY, "text-anchor": "middle" }, label)];
}

/** O(n) Vertical bars on the axes frame: equal category slots across the plot, heights from the y scale, zero as the baseline. */
export function renderBar(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "bar");
  const bars = barsOf(props, ctx);
  const { plot } = frame;
  const scene: Scene = {
    frame,
    slot: (plot.right - plot.left) / Math.max(bars.length, 1),
    baseline: clamp(frame.py(0), plot.top, plot.bottom),
    fill: toneColor(props["tone"], ["ink", "accent", "tension", "muted"], "ink"),
    locale: ctx.locale,
    ctx,
  };
  const id = asString(props["id"], "bar");
  const body = bars.map((bar, i) => barNode(bar, i, scene));
  const labels = bars.flatMap((bar, i) => labelNode(bar, i, scene));
  return [
    h("g", { "data-key": id, "data-primitive": "bar", "data-id": id }, [
      ...body,
      h("g", { "data-key": `${id}-labels` }, labels),
    ]),
  ];
}
