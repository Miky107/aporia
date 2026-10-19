import { requireFrame } from "../../frame/index.js";
import { asBoolean, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { linePath } from "../shared/path.js";
import { toneColor } from "../shared/tones.js";
import { curveSamples } from "./sample.js";

export function renderCurve(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "curve");
  const pixels = curveSamples(props, ctx).map((s) => ({ x: frame.px(s.x), y: frame.py(s.y) }));
  const path = h("path", {
    d: linePath(pixels),
    fill: "none",
    stroke: toneColor(props["tone"], ["ink", "accent", "tension", "muted"], "ink"),
    "stroke-width": 1.75,
    "stroke-linejoin": "round",
    "stroke-dasharray": asBoolean(props["dashed"], false) ? "6 4" : undefined,
  });
  return [h("g", { "data-primitive": "curve", "data-id": String(props["id"]), ...ctx.clip, ...ctx.motion }, [path])];
}
