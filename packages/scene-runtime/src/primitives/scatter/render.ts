import { render as renderValue } from "../../a11y/template.js";
import { requireFrame, type Frame } from "../../frame/index.js";
import { asNumber, asString, oneOf, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { monoText } from "../shared/text.js";
import { color, type Tone } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { dotsOf, type Dot } from "./rows.js";
import { FADED, keeperOf } from "./where.js";

const DEFAULT_RADIUS = 3;
const MIN_RADIUS = 1;
const MAX_RADIUS = 12;
const POINT_TONES: readonly Tone[] = ["ink", "accent", "tension", "muted"];
/** Advance of the 10.5px monospace point labels. */
const CHAR_W = 6.3;

interface Scene {
  readonly frame: Frame;
  readonly radius: number;
  readonly tone: Tone;
  readonly keeps: (dot: Dot) => boolean;
  readonly ctx: RenderCtx;
}

/** A radius that is not a number (an unresolved `$param`, for one) takes the default; a number is clamped to [1, 12]. */
const radiusOf = (props: Props): number =>
  Math.min(Math.max(asNumber(props["radius"], DEFAULT_RADIUS), MIN_RADIUS), MAX_RADIUS);

/** O(1) The hover text of a point: its label and info, then "(x, y)". */
const tooltipOf = (dot: Dot, scene: Scene): string =>
  [dot.label, dot.info, renderValue({ x: dot.x, y: dot.y }, scene.ctx.locale)]
    .filter((t) => t !== undefined)
    .join(" · ");

/** O(|label|) A point label beside its dot, up and right, flipped to the left near the plot's right edge. */
function labelNode(dot: Dot, cx: number, cy: number, scene: Scene): VNode[] {
  if (dot.label === undefined) return [];
  const gap = scene.radius + 3;
  const flip = cx + gap + dot.label.length * CHAR_W > scene.frame.plot.right;
  const attrs = {
    x: flip ? cx - gap : cx + gap,
    y: cy - gap + 3,
    "text-anchor": flip ? "end" : "start",
  };
  return [monoText(attrs, dot.label)];
}

/** One point as a circle with the primitive's clip and motion attributes, faded when `where` leaves it out; hover reads its info. */
function dotNode(dot: Dot, index: number, scene: Scene): VNode {
  const { frame, radius, ctx } = scene;
  const cx = frame.px(dot.x);
  const cy = frame.py(dot.y);
  const kept = scene.keeps(dot);
  const circle = h(
    "circle",
    { cx, cy, r: radius, fill: color(dot.tone ?? scene.tone), ...ctx.clip, ...ctx.motion },
    [h("title", {}, [tooltipOf(dot, scene)])],
  );
  return h("g", { "data-key": `pt${String(index)}`, ...(kept ? {} : { opacity: FADED }) }, [
    circle,
    ...labelNode(dot, cx, cy, scene),
  ]);
}

/**
 * O(n) Points on the axes frame: each well-formed pair or row at its pixel position, with its label beside it and its
 * info on hover. Points `where` leaves out fade instead of vanishing. Points outside the plot are clipped, not rejected.
 */
export function renderScatter(props: Props, ctx: RenderCtx): VNode[] {
  const scene: Scene = {
    frame: requireFrame(ctx.frame, "scatter"),
    radius: radiusOf(props),
    tone: oneOf(props["tone"], POINT_TONES, "accent"),
    keeps: keeperOf(props, ctx),
    ctx,
  };
  const id = asString(props["id"], "scatter");
  const dots = dotsOf(props, ctx).map((dot, i) => dotNode(dot, i, scene));
  return [h("g", { "data-key": id, "data-primitive": "scatter", "data-id": id }, dots)];
}
