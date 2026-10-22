import { requireFrame } from "../../frame/index.js";
import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { uiText } from "../shared/text.js";
import { toneColor } from "../shared/tones.js";
import { resolvePoint } from "../shared/value.js";
import { placeLabel } from "../vector/label.js";

/** Dot inside the plot clip; its label beside it, flipped at the frame's edges (left of any callout column), never clipped. */
export function renderPoint(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "point");
  const at = resolvePoint(props["at"], ctx);
  const [cx, cy] = [frame.px(at.x), frame.py(at.y)];
  const label = asString(props["label"], "");
  const fill = toneColor(props["tone"], ["ink", "accent", "tension"], "ink");
  const placed =
    label === "" ? undefined : placeLabel(label, { x: cx, y: cy }, frame.width, frame.height);
  const text = placed
    ? [uiText({ x: placed.x, y: placed.y, "text-anchor": placed.anchor }, placed.text)]
    : [];
  return [
    h("g", { "data-primitive": "point", "data-id": String(props["id"]), ...ctx.motion }, [
      h("g", { ...ctx.clip }, [h("circle", { cx, cy, r: 4.5, fill })]),
      ...text,
    ]),
  ];
}
