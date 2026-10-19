import { requireFrame } from "../../frame/index.js";
import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { uiText } from "../shared/text.js";
import { toneColor } from "../shared/tones.js";
import { resolvePoint } from "../shared/value.js";

export function renderPoint(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "point");
  const at = resolvePoint(props["at"], ctx);
  const [cx, cy] = [frame.px(at.x), frame.py(at.y)];
  const label = asString(props["label"], "");
  const fill = toneColor(props["tone"], ["ink", "accent", "tension"], "ink");
  const children = [
    h("circle", { cx, cy, r: 4.5, fill }),
    ...(label === "" ? [] : [uiText({ x: cx + 9, y: cy - 7 }, label)]),
  ];
  return [h("g", { "data-primitive": "point", "data-id": String(props["id"]), ...ctx.clip, ...ctx.motion }, children)];
}
