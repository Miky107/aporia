import { requireFrame, type Frame } from "../../frame/index.js";
import { isFiniteNumber, type Props } from "../../props/read.js";
import { formatNumber } from "../../format/number.js";
import { message } from "../../a11y/template.js";
import { h, type VNode } from "../../vdom/index.js";
import type { Derived, RenderCtx } from "../types.js";
import { linePath } from "../shared/path.js";
import { monoText } from "../shared/text.js";
import { color, type Tone } from "../shared/tones.js";
import { derivedNumber } from "../shared/value.js";
import { comparesToCurve, derivePrediction } from "./derive.js";
import { ghostOf, type Ghost } from "./geometry.js";
import { polylineOf } from "./polyline.js";

const DASH = "5 4";
/** Space kept between the caption's baseline and the plot's top edge. */
const CAPTION_TOP = 14;
/** Gap between a vertical ghost and its caption. */
const SIDE_GAP = 5;

/** Where the caption sits: its anchor point and which way the text runs from it. */
interface Spot {
  readonly x: number;
  readonly y: number;
  readonly anchor: "start" | "end";
}

/** The neutral grey dashed ghost: the person's guess is not yet right or wrong, so it never takes a verdict colour. */
const ghostNode = (ghost: Ghost): VNode =>
  h("path", {
    d: linePath(ghost.points),
    stroke: color("muted"),
    fill: "none",
    "stroke-width": 1.5,
    "stroke-dasharray": DASH,
  });

/** Height of one readout line in a corner's stack. */
const READOUT_LINE = 16;

/** O(P) Room the readouts stacked in the top corners take, so the caption starts below them. */
function topReadouts(ctx: RenderCtx): number {
  const count = (corner: string): number =>
    ctx.primitives.filter((p) => p["type"] === "label-readout" && p["corner"] === corner).length;
  return Math.max(count("top-left"), count("top-right")) * READOUT_LINE;
}

/** O(P) Beside a vertical ghost (flipped past the middle), else at the right end above the ghost; below top readouts. */
function spotOf(ghost: Ghost, frame: Frame, ctx: RenderCtx): Spot {
  const { plot } = frame;
  const top = frame.line ? plot.top - 4 : plot.top + CAPTION_TOP + topReadouts(ctx);
  if (ghost.axis === "x") {
    const x = ghost.points[0]?.x ?? plot.left;
    const flip = x > (plot.left + plot.right) / 2;
    return { x: flip ? x - SIDE_GAP : x + SIDE_GAP, y: top, anchor: flip ? "end" : "start" };
  }
  const last = ghost.points.at(-1)?.y ?? plot.top;
  return { x: plot.right - 8, y: Math.max(last - 6, top), anchor: "end" };
}

/** The verdict once revealed, in tension when it differs; null while masked or without a reference. */
function verdictOf(props: Props, derived: Derived, ctx: RenderCtx): [string, Tone] | null {
  if (ctx.masked) return null;
  const delta = formatNumber(derivedNumber(derived, "delta", 0), ctx.locale);
  const differs = derived["differs"] === 1;
  const tone: Tone = differs ? "tension" : "ink";
  const value = props["value"];
  if (isFiniteNumber(value) && Number.isFinite(derivedNumber(derived, "truth", Number.NaN))) {
    const key = differs ? "prediction.differs" : "prediction.matches";
    return [message(key, { value: formatNumber(value, ctx.locale), delta }, ctx.locale), tone];
  }
  if (!comparesToCurve(props["compareTo"], ctx) || polylineOf(props["polyline"]).length < 2)
    return null;
  const key = differs ? "prediction.shapeDiffers" : "prediction.shapeMatches";
  return [message(key, { value: "", delta }, ctx.locale), tone];
}

/** Before the reveal a number is captioned as the person's own ("your prediction 3"), never judged. */
function captionOf(props: Props, derived: Derived, ctx: RenderCtx): [string, Tone] | null {
  const verdict = verdictOf(props, derived, ctx);
  if (verdict) return verdict;
  const value = props["value"];
  if (!isFiniteNumber(value)) return null;
  return [
    message("prediction.yours", { value: formatNumber(value, ctx.locale) }, ctx.locale),
    "muted",
  ];
}

/**
 * Tension is never colour alone (ADR-029 §9): the verdict says "differs" or "matches" in words. The ghost stays grey
 * and dashed; the verdict waits until derived values are no longer masked.
 */
export function renderPrediction(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "prediction-overlay");
  const ghost = ghostOf(props, frame);
  const children: VNode[] = [];
  if (ghost) {
    children.push(ghostNode(ghost));
    const caption = captionOf(props, derivePrediction(props, ctx), ctx);
    const spot = spotOf(ghost, frame, ctx);
    if (caption && Number.isFinite(spot.y)) {
      const [text, tone] = caption;
      const attrs = { x: spot.x, y: spot.y, "text-anchor": spot.anchor, fill: color(tone) };
      children.push(monoText(attrs, text));
    }
  }
  return [
    h(
      "g",
      {
        "data-primitive": "prediction-overlay",
        "data-id": String(props["id"]),
        ...ctx.clip,
        ...ctx.motion,
      },
      children,
    ),
  ];
}
