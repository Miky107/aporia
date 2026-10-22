import { requireFrame } from "../../frame/index.js";
import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { fillNumbers } from "../shared/number-slots.js";
import { uiText } from "../shared/text.js";
import { toneColor } from "../shared/tones.js";
import { resolvePoint } from "../shared/value.js";
import { placePointLabel } from "./label.js";
import { obstaclesOf } from "./obstacles.js";

/**
 * Dot inside the plot clip; its label beside it (or on the side `anchor` names), moved off the scene's lines, flipped at
 * the frame's edges, never clipped. `{x}` and `{y}` in the label print the coordinates in the axes' number format.
 */
export function renderPoint(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "point");
  const at = resolvePoint(props["at"], ctx);
  const dot = { x: frame.px(at.x), y: frame.py(at.y) };
  const label = fillNumbers(asString(props["label"], ""), { x: at.x, y: at.y }, ctx.locale);
  const fill = toneColor(props["tone"], ["ink", "accent", "tension", "muted"], "ink");
  const placed =
    label === ""
      ? undefined
      : placePointLabel(label, dot, props, {
          width: frame.width,
          height: frame.height,
          obstacles: obstaclesOf(props, frame, ctx),
        });
  const text = placed
    ? [uiText({ x: placed.x, y: placed.y, "text-anchor": placed.anchor }, placed.text)]
    : [];
  return [
    h("g", { "data-primitive": "point", "data-id": String(props["id"]), ...ctx.motion }, [
      h("g", { ...ctx.clip }, [h("circle", { cx: dot.x, cy: dot.y, r: 4.5, fill })]),
      ...text,
    ]),
  ];
}
