import { requireFrame, type Frame } from "../../frame/index.js";
import { asString, RenderError, requirePair, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { Box } from "../shared/boxes.js";
import { toneColor } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { boxesOf } from "./target.js";

const BOX_FILL = 0.16;
const BAND_FILL = 0.1;

const boxNode = (box: Box, tone: string): VNode =>
  h("rect", {
    x: box.x,
    y: box.y,
    width: box.w,
    height: box.h,
    rx: 4,
    fill: tone,
    "fill-opacity": BOX_FILL,
    stroke: tone,
    "stroke-width": 1.5,
  });

/** The x interval as a band across the plot, clamped to it; undefined when none of it is visible. */
function bandNode(interval: unknown, frame: Frame, tone: string): VNode | undefined {
  const [a, b] = requirePair(interval, "highlight.interval");
  const x1 = frame.px(a);
  const x2 = frame.px(b);
  if (!Number.isFinite(x1) || !Number.isFinite(x2)) return undefined;
  const left = Math.max(Math.min(x1, x2), frame.plot.left);
  const right = Math.min(Math.max(x1, x2), frame.plot.right);
  if (right <= left) return undefined;
  return h("rect", {
    x: left,
    y: frame.plot.top,
    width: right - left,
    height: frame.plot.bottom - frame.plot.top,
    fill: tone,
    "fill-opacity": BAND_FILL,
  });
}

/** Translucent accent box around the target and an optional interval band under it. Annotations are not clipped to the plot. */
export function renderHighlight(props: Props, ctx: RenderCtx): VNode[] {
  const target = asString(props["target"], "");
  const interval = props["interval"];
  if (target === "" && interval === undefined)
    throw new RenderError("highlight needs a target or an interval");
  const tone = toneColor(props["tone"], ["accent", "tension"], "accent");
  const band =
    interval === undefined
      ? undefined
      : bandNode(interval, requireFrame(ctx.frame, "highlight"), tone);
  const boxes = target === "" ? [] : boxesOf(target, ctx).map((box) => boxNode(box, tone));
  const children = [...(band ? [band] : []), ...boxes];
  return [
    h(
      "g",
      { "data-primitive": "highlight", "data-id": String(props["id"]), "data-target": target },
      children,
    ),
  ];
}
