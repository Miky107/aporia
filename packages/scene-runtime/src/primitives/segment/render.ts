import { requireFrame } from "../../frame/index.js";
import { asBoolean, asNumber, asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { fillNumbers } from "../shared/number-slots.js";
import { uiText } from "../shared/text.js";
import { toneColor } from "../shared/tones.js";
import { resolvePoint } from "../shared/value.js";
import { placeLabelBesideSegment } from "../vector/label.js";
import { deriveSegment } from "./derive.js";

const clamp = (value: number, lo: number, hi: number): number => Math.min(Math.max(value, lo), hi);

/** O(|label|) The label beside the segment's midpoint, with `{length}` and `{slope}` in the axes' number format. Not clipped. */
function labelNodes(
  props: Props,
  ends: { from: { x: number; y: number }; to: { x: number; y: number } },
  ctx: RenderCtx,
): VNode[] {
  const label = asString(props["label"], "");
  if (label === "") return [];
  const numbers = deriveSegment(props, ctx) as Record<string, number>;
  const placed = placeLabelBesideSegment(
    fillNumbers(label, numbers, ctx.locale),
    ends,
    ctx.width,
    ctx.height,
  );
  return placed === undefined
    ? []
    : [
        uiText(
          { x: placed.x, y: placed.y, "text-anchor": placed.anchor, "font-size": 11 },
          placed.text,
        ),
      ];
}

/** O(1) A straight segment between two model points: tone, dash, width and opacity from props, an optional label at its middle. */
export function renderSegment(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "segment");
  const from = resolvePoint(props["from"], ctx);
  const to = resolvePoint(props["to"], ctx);
  const ends = {
    from: { x: frame.px(from.x), y: frame.py(from.y) },
    to: { x: frame.px(to.x), y: frame.py(to.y) },
  };
  const line = h("line", {
    x1: ends.from.x,
    y1: ends.from.y,
    x2: ends.to.x,
    y2: ends.to.y,
    stroke: toneColor(props["tone"], ["ink", "accent", "tension", "muted"], "ink"),
    "stroke-width": clamp(asNumber(props["width"], 1.5), 0.5, 6),
    "stroke-opacity":
      props["opacity"] === undefined ? undefined : clamp(asNumber(props["opacity"], 1), 0.1, 1),
    "stroke-linecap": "round",
    "stroke-dasharray": asBoolean(props["dashed"], false) ? "5 4" : undefined,
  });
  const id = String(props["id"]);
  const labels = labelNodes(props, ends, ctx);
  if (labels.length === 0)
    return [
      h("g", { "data-primitive": "segment", "data-id": id, ...ctx.clip, ...ctx.motion }, [line]),
    ];
  return [
    h("g", { "data-primitive": "segment", "data-id": id, ...ctx.motion }, [
      h("g", { ...ctx.clip }, [line]),
      ...labels,
    ]),
  ];
}
