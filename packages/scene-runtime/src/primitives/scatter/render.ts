import { render as renderValue } from "../../a11y/template.js";
import { requireFrame, type Frame } from "../../frame/index.js";
import type { Locale } from "../../i18n/locale.js";
import { asNumber, asString, type Pair, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { toneColor } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { pairsOf } from "./rows.js";

const DEFAULT_RADIUS = 3;
const MIN_RADIUS = 1;
const MAX_RADIUS = 12;
const POINT_TONES = ["accent", "tension", "muted"] as const;

interface Scene {
  readonly frame: Frame;
  readonly radius: number;
  readonly fill: string;
  readonly locale: Locale;
  readonly ctx: RenderCtx;
}

/** A radius that is not a number (an unresolved `$param`, for one) takes the default; a number is clamped to [1, 12]. */
const radiusOf = (props: Props): number =>
  Math.min(Math.max(asNumber(props["radius"], DEFAULT_RADIUS), MIN_RADIUS), MAX_RADIUS);

/** One point as a circle with the primitive's clip and motion attributes; its tooltip reads "(x, y)". */
function dotNode([x, y]: Pair, index: number, scene: Scene): VNode {
  const { frame, radius, fill, locale, ctx } = scene;
  return h(
    "circle",
    {
      "data-key": `pt${String(index)}`,
      cx: frame.px(x),
      cy: frame.py(y),
      r: radius,
      fill,
      ...ctx.clip,
      ...ctx.motion,
    },
    [h("title", {}, [renderValue({ x, y }, locale)])],
  );
}

/** O(n) Points on the axes frame: each well-formed pair at its pixel position. Points outside the plot are clipped, not rejected. */
export function renderScatter(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "scatter");
  const scene: Scene = {
    frame,
    radius: radiusOf(props),
    fill: toneColor(props["tone"], POINT_TONES, "accent"),
    locale: ctx.locale,
    ctx,
  };
  const id = asString(props["id"], "scatter");
  const dots = pairsOf(props).map((pair, i) => dotNode(pair, i, scene));
  return [h("g", { "data-key": id, "data-primitive": "scatter", "data-id": id }, dots)];
}
