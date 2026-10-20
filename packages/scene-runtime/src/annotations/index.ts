import { requireFrame, type Frame } from "../frame/index.js";
import type { RenderCtx } from "../primitives/types.js";
import { uiText } from "../primitives/shared/text.js";
import { color } from "../primitives/shared/tones.js";
import { asString, isRecord, type Props } from "../props/read.js";
import { h, type VNode } from "../vdom/index.js";
import { placeTexts, type Placements } from "./labels.js";
import { pointOf } from "./point.js";

type Painter = (annotation: Props, frame: Frame, placed?: Placements) => VNode[];

/** Every annotation paints in the tension tone (the contract carries no tone). */
const INK = color("tension");
const RING_RADIUS = 8;

const text: Painter = (a, frame, placed) => {
  const at = pointOf(a["at"]);
  const spot = placed?.get(a) ?? { x: frame.px(at.x), y: frame.py(at.y) };
  return [uiText({ x: spot.x, y: spot.y, fill: INK }, asString(a["text"], ""))];
};

const line: Painter = (a, frame) => {
  const [from, to] = [pointOf(a["from"]), pointOf(a["to"])];
  return [h("line", { x1: frame.px(from.x), y1: frame.py(from.y), x2: frame.px(to.x), y2: frame.py(to.y), stroke: INK, "stroke-width": 1.5 })];
};

const ring: Painter = (a, frame) => {
  const at = pointOf(a["at"]);
  return [h("circle", { cx: frame.px(at.x), cy: frame.py(at.y), r: RING_RADIUS, fill: "none", stroke: INK, "stroke-width": 1.5 })];
};

/** Contract annotation `type` -> painter (model coordinates). Unknown types are ignored. */
const PAINTERS: Readonly<Record<string, Painter>> = { text, line, ring };

const typeOf = (a: Props): string => asString(a["type"], "");
const isKnown = (a: Props): boolean => Object.hasOwn(PAINTERS, typeOf(a));

/**
 * The contract's declarative SVG annotations as one group on top of the figure.
 * O(annotations), plus O(n log n) label placement when the layout asks for `avoid-overlap`.
 */
export function renderAnnotations(annotations: readonly unknown[] | undefined, ctx: RenderCtx): VNode[] {
  const known = (annotations ?? []).filter(isRecord).filter(isKnown);
  if (known.length === 0) return [];
  const frame = requireFrame(ctx.frame, "annotations");
  const texts = known.filter((a) => typeOf(a) === "text");
  const placed = ctx.ext.layout?.labels === "auto" ? placeTexts(texts, frame) : undefined;
  const nodes = known.flatMap((a) => PAINTERS[typeOf(a)]?.(a, frame, placed) ?? []);
  return [h("g", { "data-layer": "annotations", ...ctx.clip }, nodes)];
}
