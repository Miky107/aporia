import type { Attrs, VNode } from "@aporia/scene-runtime/vdom";
export interface GraphicEffect {
  readonly draw: number;
  readonly fill: number;
  readonly strokeWidth: number;
  readonly start: number;
  readonly end: number;
  readonly color?: string;
  readonly fillPaint: string;
  readonly strokePaint: string;
  readonly fillOpacity: number;
  readonly strokeOpacity: number;
}
const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polygon", "polyline"]);
const clamp = (value: unknown, fallback: number) =>
  Math.max(0, Math.min(1, Number(value ?? fallback)));
export const REST_EFFECT: GraphicEffect = {
  draw: 1,
  fill: 1,
  strokeWidth: 1.5,
  start: 0,
  end: 1,
  fillPaint: "currentColor",
  strokePaint: "none",
  fillOpacity: 1,
  strokeOpacity: 1,
};
export function graphicEffect(
  parent: GraphicEffect,
  props: Readonly<Record<string, unknown>> = {},
  color?: string,
  attrs: Attrs = {},
): GraphicEffect {
  const resolved = color ?? parent.color;
  return {
    draw: parent.draw * clamp(props["draw"], 1),
    fill: parent.fill * clamp(props["fillProgress"], 1),
    strokeWidth: Number(props["strokeWidth"] ?? parent.strokeWidth),
    start: Math.max(parent.start, clamp(props["trimStart"], 0)),
    end: Math.min(parent.end, clamp(props["trimEnd"], 1)),
    fillPaint: String(attrs["fill"] ?? parent.fillPaint),
    strokePaint: String(attrs["stroke"] ?? parent.strokePaint),
    fillOpacity: paintAlpha(attrs["fill-opacity"], parent.fillOpacity),
    strokeOpacity: paintAlpha(attrs["stroke-opacity"], parent.strokeOpacity),
    ...(resolved === undefined ? {} : { color: resolved }),
  };
}
export function graphicAttributes(tree: VNode, effect: GraphicEffect): Attrs {
  const attrs = tree.attrs;
  const construction = constructing(effect);
  if (construction && ["text", "tspan", "use"].includes(tree.tag))
    throw new Error(
      "Contour construction requires explicit geometric paths; use opacity for SVG text or reused instances",
    );
  if (["text", "tspan"].includes(tree.tag) && effect.color) return { ...attrs, ...tint(effect) };
  if (!SHAPES.has(tree.tag)) return attrs;
  if (!construction && !effect.color) return attrs;
  return { ...attrs, ...tint(effect), ...(construction ? contour(effect) : {}) };
}
function constructing(effect: GraphicEffect): boolean {
  return effect.draw < 1 || effect.fill < 1 || effect.start > 0 || effect.end < 1;
}
function paintAlpha(value: unknown, inherited: number): number {
  if (typeof value !== "string" && typeof value !== "number") return inherited;
  const raw = String(value).trim().toLowerCase();
  if (raw === "initial") return 1;
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?%?$/i.test(raw)) return inherited;
  const alpha = Number(raw.replace(/%$/, "")) / (raw.endsWith("%") ? 100 : 1);
  return Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : inherited;
}
function tint(effect: GraphicEffect): Attrs {
  const color = effect.color;
  if (!color) return {};
  return {
    color,
    ...(effect.fillPaint === "none" ? {} : { fill: color }),
    ...(effect.strokePaint === "none" ? {} : { stroke: color }),
  };
}
function contour(effect: GraphicEffect): Attrs {
  const stroke = effect.strokePaint === "none" ? effect.fillPaint : effect.strokePaint;
  return {
    pathLength: 1,
    stroke: stroke === "none" ? "none" : (effect.color ?? stroke),
    "stroke-width": effect.strokeWidth,
    "stroke-opacity": effect.strokePaint === "none" ? effect.fillOpacity : effect.strokeOpacity,
    "vector-effect": "non-scaling-stroke",
    "stroke-dasharray": `${String(Math.max(0, effect.end - effect.start) * effect.draw)} 2`,
    "stroke-dashoffset": -effect.start,
    "fill-opacity": effect.draw < 1 ? 0 : effect.fillOpacity * effect.fill,
    ...(effect.draw <= 0 || effect.end <= effect.start
      ? { opacity: 0, "aria-hidden": "true" }
      : {}),
  };
}
