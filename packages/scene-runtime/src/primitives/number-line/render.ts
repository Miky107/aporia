import { formatNumber } from "../../format/number.js";
import { requireFrame, type Frame } from "../../frame/index.js";
import { RenderError } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { color } from "../shared/tones.js";
import { monoText, uiText } from "../shared/text.js";

const TICK = 5;
/** Baselines of the tick labels and of the caption under the line. */
const LABEL_DROP = 20;
const CAPTION_DROP = 40;
/** Space the marks' clip keeps around the band, so dots at the ends of the line are drawn whole. */
const CLIP_PAD = 8;

/** O(1) The frame this primitive set: a number line, never the plane of an axes listed before it. */
export function requireLine(ctx: RenderCtx): Frame {
  const frame = requireFrame(ctx.frame, "number-line");
  if (!frame.line) throw new RenderError("number-line shares its region with an axes frame");
  return frame;
}

const captionOf = (frame: Frame): string | undefined => {
  const { label, unit } = frame.x;
  if (label === undefined) return unit;
  return unit === undefined ? label : `${label} (${unit})`;
};

/** O(ticks) Clip for the marks, the line, one tick and mono label per nice step, and the caption with its unit. No arrows. */
export function renderNumberLine(_props: unknown, ctx: RenderCtx): VNode[] {
  const frame = requireLine(ctx);
  const { plot } = frame;
  const y = frame.py(0);
  const clip = h("clipPath", { id: ctx.clipId }, [
    h("rect", {
      x: plot.left - CLIP_PAD,
      y: plot.top - CLIP_PAD,
      width: plot.right - plot.left + 2 * CLIP_PAD,
      height: plot.bottom - plot.top + 2 * CLIP_PAD,
    }),
  ]);
  const ticks = frame.x.ticks.flatMap((value) => {
    const x = frame.px(value);
    return [
      h("line", { x1: x, y1: y - TICK, x2: x, y2: y + TICK, stroke: color("muted") }),
      monoText({ x, y: y + LABEL_DROP, "text-anchor": "middle" }, formatNumber(value, ctx.locale)),
    ];
  });
  const caption = captionOf(frame);
  const middle = (plot.left + plot.right) / 2;
  return [
    h("defs", {}, [clip]),
    h("g", { "data-primitive": "number-line", "stroke-width": 1 }, [
      h("line", {
        x1: plot.left,
        y1: y,
        x2: plot.right,
        y2: y,
        stroke: color("muted"),
        "stroke-width": 1.5,
      }),
      ...ticks,
      ...(caption === undefined
        ? []
        : [uiText({ x: middle, y: y + CAPTION_DROP, "text-anchor": "middle" }, caption)]),
    ]),
  ];
}
