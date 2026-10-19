import { requireFrame, type Frame } from "../frame/index.js";
import { asString, isRecord, type Props } from "../props/read.js";
import type { RenderCtx } from "../primitives/types.js";
import { resolvePoint } from "../primitives/shared/value.js";
import { uiText } from "../primitives/shared/text.js";
import { color, type Tone } from "../primitives/shared/tones.js";
import { h, type VNode } from "../vdom/index.js";

type Painter = (annotation: Props, frame: Frame, ctx: RenderCtx) => VNode[];

const stroke = (annotation: Props): string => color(asString(annotation["tone"], "tension") as Tone);

const text: Painter = (a, frame, ctx) => {
  const at = resolvePoint(a["at"], ctx);
  return [uiText({ x: frame.px(at.x), y: frame.py(at.y), fill: stroke(a) }, asString(a["text"], ""))];
};

const line: Painter = (a, frame, ctx) => {
  const [from, to] = [resolvePoint(a["from"], ctx), resolvePoint(a["to"], ctx)];
  const attrs = { x1: frame.px(from.x), y1: frame.py(from.y), x2: frame.px(to.x), y2: frame.py(to.y), stroke: stroke(a), "stroke-width": 1.5 };
  return [h("line", attrs)];
};

const ring: Painter = (a, frame, ctx) => {
  const at = resolvePoint(a["at"], ctx);
  return [h("circle", { cx: frame.px(at.x), cy: frame.py(at.y), r: 8, fill: "none", stroke: stroke(a), "stroke-width": 1.5 })];
};

/** Annotation kind -> painter (model coordinates, SPEC-03 §7). Unknown kinds are ignored. */
const PAINTERS: Readonly<Record<string, Painter>> = { text, line, segment: line, ring, point: ring };

/** Aporia's declarative SVG annotations as one group on top of the figure. */
export function renderAnnotations(annotations: readonly unknown[] | undefined, ctx: RenderCtx): VNode[] {
  const known = (annotations ?? []).filter(isRecord).filter((a) => Object.hasOwn(PAINTERS, asString(a["kind"], "")));
  if (known.length === 0) return [];
  const frame = requireFrame(ctx.frame, "annotations");
  const nodes = known.flatMap((a) => PAINTERS[asString(a["kind"], "")]?.(a, frame, ctx) ?? []);
  return [h("g", { "data-layer": "annotations", ...ctx.clip }, nodes)];
}
