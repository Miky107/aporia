import { requireFrame, type Frame } from "../../frame/index.js";
import type { Sample } from "../../model/index.js";
import { asString, RenderError, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { arrowPath } from "../shared/boxes.js";
import { uiText } from "../shared/text.js";
import { toneColor } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { placeLabelAlong } from "./label.js";
import { arrowOf } from "./points.js";

const SHAFT_WIDTH = 1.8;

/** Pixel position of a model point; throws when the scale cannot place it (e.g. log of a non-positive value). */
function pixelOf(point: Sample, frame: Frame): { x: number; y: number } {
  const x = frame.px(point.x);
  const y = frame.py(point.y);
  if (!Number.isFinite(x) || !Number.isFinite(y))
    throw new RenderError("vector lies outside the scale");
  return { x, y };
}

/**
 * Arrow from origin to origin + components with its label beside the tip. The arrow is clipped to the plot; the label is
 * not, but stays inside the frame, left of any callout column.
 */
export function renderVector(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "vector");
  const { origin, tip } = arrowOf(props, ctx);
  const start = pixelOf(origin, frame);
  const end = pixelOf(tip, frame);
  const tone = toneColor(props["tone"], ["ink", "accent", "tension"], "accent");
  const shaft = h("path", {
    d: arrowPath({ x1: start.x, y1: start.y, x2: end.x, y2: end.y }),
    fill: "none",
    stroke: tone,
    "stroke-width": SHAFT_WIDTH,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
  const placed = placeLabelAlong(
    asString(props["label"], ""),
    { from: start, to: end },
    frame.width,
    frame.height,
  );
  const label = placed
    ? [uiText({ x: placed.x, y: placed.y, "text-anchor": placed.anchor }, placed.text)]
    : [];
  return [
    h("g", { "data-primitive": "vector", "data-id": String(props["id"]) }, [
      h("g", { ...ctx.clip, ...ctx.motion }, [shaft]),
      ...label,
    ]),
  ];
}
