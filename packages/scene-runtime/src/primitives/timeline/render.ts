import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { monoText } from "../shared/text.js";
import { color, GRID_LINE } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { PAD } from "../text-frame/layout.js";
import { eventsOf, formatAt, scaleOf, type Scale } from "./events.js";
import { placeLabels, ROW_H, type Placed } from "./place.js";

const TOP = 8;
const TICKS = 4;

interface Geometry {
  readonly axisY: number;
  readonly rows: number;
}

const geometry = (height: number): Geometry => {
  const axisY = Math.max(height - 28, 0);
  return { axisY, rows: Math.max(Math.floor((axisY - TOP - 6) / ROW_H), 1) };
};

const xOf = (at: number, scale: Scale, width: number): number =>
  PAD + Math.min(Math.max((at - scale.lo) / (scale.hi - scale.lo), 0), 1) * Math.max(width - 2 * PAD, 0);

function tickNodes(scale: Scale, width: number, axisY: number): VNode[] {
  return Array.from({ length: TICKS }, (_, i) => {
    const frac = i / (TICKS - 1);
    const x = PAD + frac * Math.max(width - 2 * PAD, 0);
    const anchor = i === 0 ? "start" : i === TICKS - 1 ? "end" : "middle";
    return h("g", { "data-key": `tick${String(i)}` }, [
      h("line", { x1: x, y1: axisY, x2: x, y2: axisY + 4, stroke: GRID_LINE }),
      monoText({ x, y: axisY + 16, "text-anchor": anchor }, formatAt(scale.lo + frac * (scale.hi - scale.lo), scale.isDate)),
    ]);
  });
}

function eventNode(p: Placed, selected: boolean, axisY: number, isDate: boolean): VNode {
  const labelY = Math.max(axisY - 8 - p.row * ROW_H, TOP);
  const ink = color("ink");
  const marker = selected
    ? [h("circle", { cx: p.x, cy: axisY, r: 7, fill: "none", stroke: color("accent"), "stroke-width": 2 }), h("circle", { cx: p.x, cy: axisY, r: 4, fill: color("accent") })]
    : [h("circle", { cx: p.x, cy: axisY, r: 4, fill: "#ffffff", stroke: ink, "stroke-width": 1.5 })];
  const label = p.text === "" ? [] : [monoText({ x: p.labelX, y: labelY, fill: ink, "font-weight": selected ? 700 : 400, "text-decoration": selected ? "underline" : undefined }, p.text)];
  return h("g", { "data-key": p.event.id, "data-selected": selected ? "true" : "false" }, [
    h("title", {}, [`${p.event.label} (${formatAt(p.event.at, isDate)})`]),
    h("line", { x1: p.x, y1: axisY, x2: p.x, y2: labelY + 2, stroke: selected ? color("accent") : "#9aa5b1", "stroke-dasharray": selected ? undefined : "2 2" }),
    ...marker,
    ...label,
  ]);
}

/** O(n log n) horizontal axis with staggered, non-overlapping labels; events outside `range` are zoomed out. */
export function renderTimeline(props: Props, ctx: RenderCtx): VNode[] {
  const { events, isDate } = eventsOf(props, ctx);
  const scale = scaleOf(props, events, isDate);
  const { axisY, rows } = geometry(ctx.height);
  const visible = events.filter((e) => e.at >= scale.lo && e.at <= scale.hi).map((event) => ({ event, x: xOf(event.at, scale, ctx.width) }));
  const selected = asString(props["selected"], "");
  const placed = placeLabels(visible, ctx.width, rows).map((p) => eventNode(p, p.event.id === selected, axisY, scale.isDate));
  const axis = h("line", { x1: PAD, y1: axisY, x2: Math.max(ctx.width - PAD, PAD), y2: axisY, stroke: color("ink"), "stroke-width": 1.5 });
  const id = asString(props["id"], "timeline");
  return [h("g", { "data-key": id, "data-primitive": "timeline", "data-id": id }, [axis, ...tickNodes(scale, ctx.width, axisY), ...placed])];
}
