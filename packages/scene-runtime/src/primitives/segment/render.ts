import { requireFrame } from "../../frame/index.js";
import { asBoolean, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { toneColor } from "../shared/tones.js";
import { resolvePoint } from "../shared/value.js";

export function renderSegment(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "segment");
  const from = resolvePoint(props["from"], ctx);
  const to = resolvePoint(props["to"], ctx);
  const line = h("line", {
    x1: frame.px(from.x),
    y1: frame.py(from.y),
    x2: frame.px(to.x),
    y2: frame.py(to.y),
    stroke: toneColor(props["tone"], ["ink", "accent", "tension", "muted"], "ink"),
    "stroke-width": 1.5,
    "stroke-linecap": "round",
    "stroke-dasharray": asBoolean(props["dashed"], false) ? "5 4" : undefined,
  });
  return [h("g", { "data-primitive": "segment", "data-id": String(props["id"]), ...ctx.clip, ...ctx.motion }, [line])];
}
