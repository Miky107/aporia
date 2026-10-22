import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { monoText } from "../shared/text.js";
import { color } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { PAD } from "../text-frame/layout.js";
import { eventsOf, formatAt, scaleOf, type Scale, type TimelineEvent } from "./events.js";
import { drawLanes } from "./lanes.js";
import { placeLabels, ROW_H, type Placed } from "./place.js";
import { styleOf } from "./style.js";

const TOP = 8;
const BOTTOM = 8;
const TICKS = 4;
/** Baseline of the first label row above the axis, and under it (clears the stems). */
const ABOVE_GAP = 8;
const BELOW_GAP = 22;
/** Room kept along the bottom edge for the scale labels. */
const SCALE_H = 14;

type Side = "above" | "below";
interface Item {
  readonly event: TimelineEvent;
  readonly x: number;
}

interface Geometry {
  readonly axisY: number;
  readonly above: number;
  readonly below: number;
}

/** The axis sits at mid-height so labels stack above and below it and the whole canvas is used. */
const geometry = (height: number): Geometry => {
  const axisY = Math.max(Math.round(height / 2), TOP);
  const above = Math.max(Math.floor((axisY - TOP - 6) / ROW_H), 1);
  const below = Math.floor((height - BOTTOM - SCALE_H - (axisY + BELOW_GAP)) / ROW_H) + 1;
  return { axisY, above, below: Math.max(below, 0) };
};

const xOf = (at: number, scale: Scale, width: number): number =>
  PAD +
  Math.min(Math.max((at - scale.lo) / (scale.hi - scale.lo), 0), 1) * Math.max(width - 2 * PAD, 0);

/** Events alternate between the two sides in x order; without room below, every label goes above. */
function splitSides(items: readonly Item[], geo: Geometry): Record<Side, Item[]> {
  const sorted = items.toSorted((a, b) => a.x - b.x || a.event.id.localeCompare(b.event.id));
  if (geo.below < 1) return { above: sorted, below: [] };
  return {
    above: sorted.filter((_, i) => i % 2 === 0),
    below: sorted.filter((_, i) => i % 2 === 1),
  };
}

const labelYOf = (p: Placed, side: Side, axisY: number): number =>
  side === "above"
    ? Math.max(axisY - ABOVE_GAP - p.row * ROW_H, TOP)
    : axisY + BELOW_GAP + p.row * ROW_H;

/** Tick marks sit on the axis; their labels run along the bottom edge, clear of the event rows. */
function tickNodes(scale: Scale, width: number, axisY: number, height: number): VNode[] {
  return Array.from({ length: TICKS }, (_, i) => {
    const frac = i / (TICKS - 1);
    const x = PAD + frac * Math.max(width - 2 * PAD, 0);
    const anchor = i === 0 ? "start" : i === TICKS - 1 ? "end" : "middle";
    return h("g", { "data-key": `tick${String(i)}` }, [
      h("line", { x1: x, y1: axisY - 4, x2: x, y2: axisY + 4, stroke: color("muted") }),
      monoText(
        { x, y: height - BOTTOM, "text-anchor": anchor },
        formatAt(scale.lo + frac * (scale.hi - scale.lo), scale.isDate),
      ),
    ]);
  });
}

/** The stem keeps its quiet grey unless the state carries meaning. */
const stemColor = (state: TimelineEvent["state"]): string =>
  state === "missed" ? color("tension") : state === "done" ? color("ink") : color("muted");

/** The side of the axis an event's label sits on, and the axis row. */
interface Anchor {
  readonly side: Side;
  readonly axisY: number;
}

/** O(1) The dot on the axis in the event's state, ringed when selected. */
function markerOf(p: Placed, axisY: number, selected: boolean): VNode[] {
  const look = styleOf(p.event.state ?? "plain", selected);
  const ring = selected
    ? [
        h("circle", {
          cx: p.x,
          cy: axisY,
          r: 7,
          fill: "none",
          stroke: look.stroke,
          "stroke-width": 2,
        }),
      ]
    : [];
  const dot = h("circle", {
    cx: p.x,
    cy: axisY,
    r: 4,
    fill: look.fill,
    stroke: selected ? undefined : look.stroke,
    "stroke-width": selected ? undefined : 1.5,
    "stroke-dasharray": look.dash,
  });
  return [...ring, dot];
}

/** O(1) The event's label, bold and underlined when selected; nothing when the placement dropped it. */
function labelOf(p: Placed, labelY: number, selected: boolean): VNode[] {
  if (p.text === "") return [];
  const attrs = {
    x: p.labelX,
    y: labelY,
    fill: color("ink"),
    "font-weight": selected ? 700 : 400,
    "text-decoration": selected ? "underline" : undefined,
  };
  return [monoText(attrs, p.text)];
}

function eventNode(p: Placed, anchor: Anchor, selected: boolean, isDate: boolean): VNode {
  const { side, axisY } = anchor;
  const labelY = labelYOf(p, side, axisY);
  const stemEnd = side === "above" ? labelY + 2 : labelY - 10;
  const state = p.event.state ?? "plain";
  const stem = h("line", {
    x1: p.x,
    y1: axisY,
    x2: p.x,
    y2: stemEnd,
    stroke: selected ? color("accent") : stemColor(p.event.state),
    "stroke-dasharray": selected ? undefined : "2 2",
  });
  const attrs = {
    "data-key": p.event.id,
    "data-selected": selected ? "true" : "false",
    "data-state": state === "plain" ? undefined : state,
  };
  return h("g", attrs, [
    h("title", {}, [`${p.event.label} (${formatAt(p.event.at, isDate)})`]),
    stem,
    ...markerOf(p, axisY, selected),
    ...labelOf(p, labelY, selected),
  ]);
}

/** O(n log n) horizontal axis at mid-height with staggered, non-overlapping labels above and below; events outside `range` are zoomed out. */
export function renderTimeline(props: Props, ctx: RenderCtx): VNode[] {
  const { events, isDate } = eventsOf(props, ctx);
  const scale = scaleOf(props, events, isDate);
  const id = asString(props["id"], "timeline");
  const selected = asString(props["selected"], "");
  if (events.some((e) => (e.lane ?? "") !== "")) {
    const body = drawLanes(events, scale, ctx, selected);
    return [
      h(
        "g",
        { "data-key": id, "data-primitive": "timeline", "data-id": id, "data-layout": "lanes" },
        body,
      ),
    ];
  }
  const geo = geometry(ctx.height);
  const visible = events
    .filter((e) => e.at >= scale.lo && e.at <= scale.hi)
    .map((event) => ({ event, x: xOf(event.at, scale, ctx.width) }));
  const sides = splitSides(visible, geo);
  const nodesOf = (side: Side, rows: number): VNode[] =>
    placeLabels(sides[side], ctx.width, rows).map((p) =>
      eventNode(p, { side, axisY: geo.axisY }, p.event.id === selected, scale.isDate),
    );
  const axis = h("line", {
    x1: PAD,
    y1: geo.axisY,
    x2: Math.max(ctx.width - PAD, PAD),
    y2: geo.axisY,
    stroke: color("ink"),
    "stroke-width": 1.5,
  });
  const body = [
    axis,
    ...tickNodes(scale, ctx.width, geo.axisY, ctx.height),
    ...nodesOf("above", geo.above),
    ...nodesOf("below", geo.below),
  ];
  return [h("g", { "data-key": id, "data-primitive": "timeline", "data-id": id }, body)];
}
