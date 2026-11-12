import { requireFrame, type Frame } from "../../frame/index.js";
import type { Sample } from "../../model/index.js";
import { asBoolean, asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { linePath } from "../shared/path.js";
import { uiText } from "../shared/text.js";
import { toneColor } from "../shared/tones.js";
import { CHAR_W } from "../text-frame/layout.js";
import { placeLabel } from "../vector/label.js";
import { curveSamples } from "./sample.js";

const GAP = 8;
const EDGE = 4;
const ASCENT = 11;

interface Spot {
  readonly x: number;
  readonly y: number;
  readonly anchor: "start" | "end";
  readonly text?: string;
}

/**
 * O(samples) Where the curve's name sits: beside its visible end on the side the curve does not occupy (below-right
 * or above-left of a rising end, the reverse for a falling one); when neither fits the canvas, beside the nearest
 * earlier sample where it does.
 */
function labelSpot(
  w: number,
  samples: readonly Sample[],
  frame: Frame,
  ctx: RenderCtx,
): Spot | undefined {
  const [x0, x1] = frame.x.range;
  const [y0, y1] = frame.y.range;
  const inside = (s: Sample | undefined): s is Sample =>
    s !== undefined &&
    Number.isFinite(s.y) &&
    s.x >= Math.min(x0, x1) &&
    s.x <= Math.max(x0, x1) &&
    s.y >= Math.min(y0, y1) &&
    s.y <= Math.max(y0, y1);
  const fits = (left: number, baseline: number): boolean =>
    left >= EDGE &&
    left + w <= ctx.width - EDGE &&
    baseline - ASCENT >= EDGE &&
    baseline <= ctx.height - EDGE;
  let atEnd = true;
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    const s = samples[i];
    if (!inside(s)) continue;
    const p = { x: frame.px(s.x), y: frame.py(s.y) };
    const before = samples[i - 1];
    const rising = inside(before) && frame.py(before.y) > p.y;
    const above = p.y - GAP;
    const below = p.y + GAP + ASCENT;
    const right = { x: p.x + GAP, y: rising ? below : above, anchor: "start" } as const;
    if (fits(right.x, right.y)) return right;
    const left = { x: p.x - GAP, y: rising ? above : below, anchor: "end" } as const;
    if (atEnd && fits(left.x - w, left.y)) return left;
    atEnd = false;
  }
  return undefined;
}

/** O(samples) A name too long to sit clear of the curve: cut to the canvas, beside the last finite sample. */
function fallbackSpot(
  label: string,
  samples: readonly Sample[],
  frame: Frame,
  ctx: RenderCtx,
): Spot | undefined {
  const end = samples.findLast((s) => Number.isFinite(s.y));
  if (end === undefined) return undefined;
  const y = Math.min(Math.max(frame.py(end.y), 0), ctx.height);
  return placeLabel(label, { x: frame.px(end.x), y }, ctx.width, ctx.height);
}

/** O(samples) The curve's name, kept inside the canvas and off the curve. Not clipped. */
function labelNodes(
  props: Props,
  samples: readonly Sample[],
  frame: Frame,
  ctx: RenderCtx,
): VNode[] {
  const label = asString(props["label"], "");
  if (label === "") return [];
  const spot =
    labelSpot(label.length * CHAR_W, samples, frame, ctx) ??
    fallbackSpot(label, samples, frame, ctx);
  if (spot === undefined) return [];
  return [
    uiText(
      { x: spot.x, y: spot.y, "text-anchor": spot.anchor, "font-size": 11 },
      spot.text ?? label,
    ),
  ];
}

export function renderCurve(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "curve");
  const samples = curveSamples(props, ctx);
  const pixels = samples.map((s) => ({ x: frame.px(s.x), y: frame.py(s.y) }));
  const path = h("path", {
    d: linePath(pixels),
    fill: "none",
    stroke: toneColor(props["tone"], ["ink", "accent", "tension", "muted"], "ink"),
    "stroke-width": 1.75,
    "stroke-linejoin": "round",
    "stroke-dasharray": asBoolean(props["dashed"], false) ? "6 4" : undefined,
  });
  const id = String(props["id"]);
  const labels = labelNodes(props, samples, frame, ctx);
  if (labels.length === 0)
    return [
      h("g", { "data-primitive": "curve", "data-id": id, ...ctx.clip, ...ctx.motion }, [path]),
    ];
  return [
    h("g", { "data-primitive": "curve", "data-id": id, ...ctx.motion }, [
      h("g", { ...ctx.clip }, [path]),
      ...labels,
    ]),
  ];
}
