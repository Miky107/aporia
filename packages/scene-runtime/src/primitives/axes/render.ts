import { formatNumber } from "../../format/number.js";
import type { Locale } from "../../i18n/locale.js";
import { requireFrame, type Axis, type Frame } from "../../frame/index.js";
import { h, type VNode } from "../../vdom/index.js";
import type { Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { categoryAxes } from "./categories.js";
import { color, GRID_LINE } from "../shared/tones.js";
import { monoText, uiText } from "../shared/text.js";

const TICK = 4;

const xTick = (frame: Frame, value: number, locale: Locale): VNode[] => {
  const x = frame.px(value);
  const { bottom, top } = frame.plot;
  return [
    ...(frame.grid ? [h("line", { x1: x, y1: top, x2: x, y2: bottom, stroke: GRID_LINE })] : []),
    h("line", { x1: x, y1: bottom, x2: x, y2: bottom + TICK, stroke: color("muted") }),
    monoText({ x, y: bottom + 16, "text-anchor": "middle" }, formatNumber(value, locale)),
  ];
};

const yTick = (frame: Frame, value: number, locale: Locale): VNode[] => {
  const y = frame.py(value);
  const { left, right } = frame.plot;
  return [
    ...(frame.grid ? [h("line", { x1: left, y1: y, x2: right, y2: y, stroke: GRID_LINE })] : []),
    h("line", { x1: left - TICK, y1: y, x2: left, y2: y, stroke: color("muted") }),
    monoText({ x: left - 8, y: y + 3.5, "text-anchor": "end" }, formatNumber(value, locale)),
  ];
};

const captionOf = (axis: Axis, fallback: string): string => {
  const label = axis.label ?? fallback;
  return axis.unit ? `${label} (${axis.unit})` : label;
};

function captions(frame: Frame): VNode[] {
  const { plot } = frame;
  const middleY = (plot.top + plot.bottom) / 2;
  return [
    uiText(
      { x: (plot.left + plot.right) / 2, y: frame.height - 6, "text-anchor": "middle" },
      captionOf(frame.x, "x"),
    ),
    uiText(
      {
        x: 12,
        y: middleY,
        "text-anchor": "middle",
        transform: `rotate(-90 12 ${String(Math.round(middleY))})`,
      },
      captionOf(frame.y, "y"),
    ),
  ];
}

/** Clip path, grid, axis lines, ticks with mono labels, and captions with units; bar category axes carry no numeric ticks. */
export function renderAxes(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "axes");
  const { plot } = frame;
  const clip = h("clipPath", { id: ctx.clipId }, [
    h("rect", {
      x: plot.left,
      y: plot.top,
      width: plot.right - plot.left,
      height: plot.bottom - plot.top,
    }),
  ]);
  const lines = [
    h("line", {
      x1: plot.left,
      y1: plot.bottom,
      x2: plot.right,
      y2: plot.bottom,
      stroke: color("muted"),
    }),
    h("line", {
      x1: plot.left,
      y1: plot.top,
      x2: plot.left,
      y2: plot.bottom,
      stroke: color("muted"),
    }),
  ];
  const categorical = categoryAxes(props, ctx);
  const ticks = [
    ...(categorical.has("x") ? [] : frame.x.ticks.flatMap((v) => xTick(frame, v, ctx.locale))),
    ...(categorical.has("y") ? [] : frame.y.ticks.flatMap((v) => yTick(frame, v, ctx.locale))),
  ];
  return [
    h("defs", {}, [clip]),
    h("g", { "data-primitive": "axes", "stroke-width": 1 }, [
      ...lines,
      ...ticks,
      ...captions(frame),
    ]),
  ];
}
