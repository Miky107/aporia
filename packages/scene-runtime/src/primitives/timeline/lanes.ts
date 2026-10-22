import { RenderError } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { monoText } from "../shared/text.js";
import { color, GRID_LINE, TEXT_INK } from "../shared/tones.js";
import { PAD } from "../text-frame/layout.js";
import { formatAt, type Scale, type TimelineEvent } from "./events.js";
import { LABEL_W } from "./place.js";
import { styleOf } from "./style.js";

const TOP = 8;
const SCALE_H = 22;
const MIN_ROW = 26;
const MAX_ROW = 48;
const SPAN_H = 10;
const TICKS = 4;
/** Share of the width the lane names may take at most. */
const NAME_SHARE = 0.32;

interface Lanes {
  readonly names: readonly string[];
  readonly left: number;
  readonly right: number;
  readonly rowH: number;
  readonly scale: Scale;
}

/** O(n) The lane names in first-seen order (events without a lane share an unnamed one). */
const laneNames = (events: readonly TimelineEvent[]): string[] => [
  ...new Set(events.map((e) => e.lane ?? "")),
];

/** O(1) A name cut with an ellipsis to `chars`. */
const cut = (text: string, chars: number): string =>
  text.length <= chars ? text : chars >= 2 ? `${text.slice(0, chars - 1)}…` : "";

/** O(n) The rows and the time axis of a lanes timeline at this size; RenderError when the rows do not fit. */
function lanesOf(
  events: readonly TimelineEvent[],
  scale: Scale,
  size: { width: number; height: number },
): Lanes {
  const names = laneNames(events);
  const longest = Math.max(...names.map((n) => n.length), 0);
  const left = PAD + Math.min(longest * LABEL_W + 10, size.width * NAME_SHARE);
  const rowH = Math.min(MAX_ROW, (size.height - TOP - SCALE_H) / names.length);
  if (rowH < MIN_ROW) throw new RenderError("timeline lanes do not fit the canvas");
  return { names, left, right: size.width - PAD, rowH, scale };
}

const xAt = (l: Lanes, at: number): number => {
  const f = (at - l.scale.lo) / (l.scale.hi - l.scale.lo);
  return l.left + Math.min(Math.max(f, 0), 1) * Math.max(l.right - l.left, 0);
};

/** O(1) Middle height of lane k. */
const rowY = (l: Lanes, k: number): number => TOP + (k + 0.5) * l.rowH;

/** O(lanes) Each lane's name on the left and a faint rule across. */
function laneRows(l: Lanes): VNode[] {
  const chars = Math.floor((l.left - PAD - 10) / LABEL_W);
  return l.names.map((name, k) =>
    h("g", { "data-lane": name }, [
      h("line", { x1: l.left, y1: rowY(l, k), x2: l.right, y2: rowY(l, k), stroke: GRID_LINE }),
      monoText(
        { x: l.left - 10, y: rowY(l, k) + 4, "text-anchor": "end", fill: TEXT_INK },
        cut(name, chars),
      ),
    ]),
  );
}

/** O(1) How many scale ticks fit across without their labels running into each other: 1 (the start) to TICKS. */
function tickCount(l: Lanes): number {
  const label = formatAt(l.scale.hi, l.scale.isDate).length * LABEL_W + 12;
  // A middle label is centred on its tick and the two end ones hang inwards, so ticks need 1.5 labels between them.
  const span = Math.max(l.right - l.left, 0);
  if (span < 2 * label) return 1;
  return Math.min(Math.max(Math.floor(span / (1.5 * label)) + 1, 2), TICKS);
}

/** O(1) The time scale under the lanes. */
function scaleRow(l: Lanes): VNode[] {
  const y = TOP + l.names.length * l.rowH;
  const ticks = tickCount(l);
  return Array.from({ length: ticks }, (_, i) => {
    const f = ticks === 1 ? 0 : i / (ticks - 1);
    const x = l.left + f * Math.max(l.right - l.left, 0);
    const anchor = i === 0 ? "start" : i === ticks - 1 ? "end" : "middle";
    return h("g", { "data-key": `tick${String(i)}` }, [
      h("line", { x1: x, y1: y, x2: x, y2: y + 4, stroke: color("muted") }),
      monoText(
        { x, y: y + 16, "text-anchor": anchor },
        formatAt(l.scale.lo + f * (l.scale.hi - l.scale.lo), l.scale.isDate),
      ),
    ]);
  });
}

/** O(1) A span as a bar from its start to its end, or a point as a dot, in the style of its state. */
function markOf(e: TimelineEvent, l: Lanes, y: number, selected: boolean): VNode {
  const s = styleOf(e.state ?? "plain", selected);
  const x = xAt(l, e.at);
  const base = { stroke: s.stroke, "stroke-width": 1.5, "stroke-dasharray": s.dash, fill: s.fill };
  if (e.end === undefined) return h("circle", { cx: x, cy: y, r: 5, ...base });
  const w = Math.max(xAt(l, e.end) - x, 2);
  return h("rect", { x, y: y - SPAN_H / 2, width: w, height: SPAN_H, rx: 2, ...base });
}

/** O(n) Room right of each event before the next one in its lane, so labels never run into each other. */
function roomOf(events: readonly TimelineEvent[], l: Lanes, e: TimelineEvent): number {
  const x = xAt(l, e.at);
  const next = events
    .filter((o) => o !== e && (o.lane ?? "") === (e.lane ?? "") && xAt(l, o.at) > x)
    .map((o) => xAt(l, o.at));
  return Math.min(l.right + PAD, ...next) - x - 6;
}

function eventOf(
  events: readonly TimelineEvent[],
  e: TimelineEvent,
  l: Lanes,
  selected: string,
): VNode {
  const k = l.names.indexOf(e.lane ?? "");
  const y = rowY(l, k);
  const on = e.id === selected;
  const text = cut(e.label, Math.floor(roomOf(events, l, e) / LABEL_W));
  const label =
    text === ""
      ? []
      : [
          monoText(
            { x: xAt(l, e.at), y: y - 9, fill: TEXT_INK, "font-weight": on ? 700 : 400 },
            text,
          ),
        ];
  return h(
    "g",
    { "data-key": e.id, "data-selected": on ? "true" : "false", "data-state": e.state ?? "plain" },
    [
      h("title", {}, [`${e.label} (${formatAt(e.at, l.scale.isDate)})`]),
      markOf(e, l, y, on),
      ...label,
    ],
  );
}

/** O(n^2) Events in named rows, one lane per name, with spans as bars and each state drawn its own way. */
export function drawLanes(
  events: readonly TimelineEvent[],
  scale: Scale,
  size: { width: number; height: number },
  selected: string,
): VNode[] {
  const l = lanesOf(events, scale, size);
  const shown = events.filter((e) => (e.end ?? e.at) >= scale.lo && e.at <= scale.hi);
  return [...laneRows(l), ...scaleRow(l), ...shown.map((e) => eventOf(shown, e, l, selected))];
}
