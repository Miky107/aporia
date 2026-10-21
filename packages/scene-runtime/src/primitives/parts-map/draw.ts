import { h, round, type VNode } from "../../vdom/index.js";
import { placeLabels, type PlacedLabel, type Rect } from "../graph-nodes/labels.js";
import { haloText } from "../shared/boxes.js";
import { ACCENT_SOFT, color, TEXT_MUTED } from "../shared/tones.js";
import type { Flow, Part, PartsMap, Pt } from "./model.js";

type Focus = "selected" | "plain" | "pending";

/** Opacity of a part or flow whose stage has not come yet. */
const PENDING_OPACITY = 0.3;
/** Wash of a part that is not current: enough to read as a region, never a block of colour. */
const WASH = 0.12;
/** Label box of 10px UI text, the same estimate the graph's label placer uses. */
const CHAR_W = 6.2;
const LABEL_H = 13;
const ASCENT = 10;
/** Space kept between a flow's end and the label it points at. */
const CLEAR = 5;
/** How far a flow bows to the left of its travel, as a share of its length; opposite flows bow apart. */
const BOW = 0.14;
const HEAD = 7;
const SPREAD = 0.45;
const FLOW_SECONDS = 1.6;
const FLOW_R = 3.5;

const ACCENT = color("accent");

/** O(1) The current stage is accented, later ones are pending, earlier ones plain; without a step-through all are plain. */
function focusOf(stage: number | undefined, step: number | undefined): Focus {
  if (stage === undefined || step === undefined) return "plain";
  const now = Math.round(step);
  return stage === now ? "selected" : stage > now ? "pending" : "plain";
}

const dim = (focus: Focus): Record<string, number> =>
  focus === "pending" ? { opacity: PENDING_OPACITY } : {};

/** O(1) One part: its outline washed in its tone, accented while current. */
function partNode(part: Part, focus: Focus): VNode {
  const hot = focus === "selected";
  const paint = {
    fill: hot ? ACCENT_SOFT : color(part.tone),
    "fill-opacity": hot ? 1 : WASH,
    stroke: hot ? ACCENT : color(part.tone),
    "stroke-width": hot ? 2 : 1.25,
    "stroke-linejoin": "round",
  };
  const body =
    "d" in part.shape
      ? h("path", { d: part.shape.d, ...paint })
      : h("ellipse", { ...part.shape, ...paint });
  return h("g", { "data-key": `part:${part.id}`, "data-state": focus, ...dim(focus) }, [body]);
}

const rectOf = (l: PlacedLabel): Rect => ({
  x: l.x - (l.text.length * CHAR_W) / 2,
  y: l.y - ASCENT,
  w: l.text.length * CHAR_W,
  h: LABEL_H,
});

/** O(1) Distance from a label's centre to its edge along a direction, plus a little air; 0 when there is no label. */
function clearance(box: Rect | undefined, d: Pt): number {
  if (box === undefined) return CLEAR;
  const tx = Math.abs(d.x) < 1e-9 ? Infinity : box.w / 2 / Math.abs(d.x);
  const ty = Math.abs(d.y) < 1e-9 ? Infinity : box.h / 2 / Math.abs(d.y);
  return Math.min(tx, ty) + CLEAR;
}

const centreOf = (r: Rect): Pt => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const fmt = (p: Pt): string => `${String(round(p.x))} ${String(round(p.y))}`;

interface Route {
  readonly flow: Flow;
  readonly d: string;
  readonly head: string;
  readonly mid: Pt;
}

/** O(1) A flow as a gentle bow from the label of its source to the label of its target, ending in an arrowhead. */
function routeOf(
  flow: Flow,
  ends: { readonly a: Pt; readonly b: Pt },
  boxes: { readonly a?: Rect; readonly b?: Rect },
): Route {
  const { a, b } = ends;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const d = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const room = len * 0.35;
  const s = Math.min(clearance(boxes.a, d), room);
  const e = Math.min(clearance(boxes.b, d), room);
  const start = { x: a.x + d.x * s, y: a.y + d.y * s };
  const end = { x: b.x - d.x * e, y: b.y - d.y * e };
  const bow = len * BOW;
  const c = { x: (start.x + end.x) / 2 + d.y * bow, y: (start.y + end.y) / 2 - d.x * bow };
  const angle = Math.atan2(end.y - c.y, end.x - c.x);
  const wing = (sign: number): Pt => ({
    x: end.x - HEAD * Math.cos(angle + sign * SPREAD),
    y: end.y - HEAD * Math.sin(angle + sign * SPREAD),
  });
  const mid = {
    x: 0.25 * start.x + 0.5 * c.x + 0.25 * end.x,
    y: 0.25 * start.y + 0.5 * c.y + 0.25 * end.y,
  };
  return {
    flow,
    d: `M${fmt(start)}Q${fmt(c)} ${fmt(end)}`,
    head: `M${fmt(wing(1))}L${fmt(end)}L${fmt(wing(-1))}`,
    mid,
  };
}

/** O(1) One flow: its bow and arrowhead, with a token running along it while its stage is current. */
function flowNode(r: Route, focus: Focus, motion: boolean): VNode {
  const hot = focus === "selected";
  const stroke = hot ? ACCENT : TEXT_MUTED;
  const width = hot ? 2 : 1.25;
  const token =
    motion && hot
      ? [
          h("circle", { r: FLOW_R, fill: ACCENT, "data-flow": "token" }, [
            h("animateMotion", {
              dur: `${String(FLOW_SECONDS)}s`,
              repeatCount: "indefinite",
              path: r.d,
            }),
          ]),
        ]
      : [];
  return h(
    "g",
    { "data-key": `flow:${r.flow.from}>${r.flow.to}`, "data-state": focus, ...dim(focus) },
    [
      h("path", { d: r.d, fill: "none", stroke, "stroke-width": width, "stroke-linecap": "round" }),
      h("path", {
        d: r.head,
        fill: "none",
        stroke,
        "stroke-width": width,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
      ...token,
    ],
  );
}

/** O(P^2) Each part's label near its anchor, clear of the labels placed before it; a label with no clear spot is left out. */
function partLabels(parts: readonly Part[], bounds: Rect): Map<string, PlacedLabel> {
  const found = new Map<string, PlacedLabel>();
  for (const p of parts) {
    if (p.label === "") continue;
    const [spot] = placeLabels(
      [{ text: p.label, at: { x: p.anchor.x, y: p.anchor.y + 4 } }],
      [...found.values()].map(rectOf),
      bounds,
    );
    if (spot) found.set(p.id, spot);
  }
  return found;
}

export interface DrawOptions {
  /** Labels stay inside this box. */
  readonly bounds: Rect;
  readonly motion: boolean;
}

/** O(P*V + (P+F)^2) The parts (largest first, so a small part inside a larger one stays on top), the flows, then the labels. */
export function drawPartsMap(map: PartsMap, opts: DrawOptions): VNode[] {
  const parts = [...map.parts].sort((p, q) => q.area - p.area);
  const boxOf = partLabels(map.parts, opts.bounds);
  const placed = [...boxOf.values()];
  const routes = map.flows.map((f) => {
    const [la, lb] = [boxOf.get(f.from), boxOf.get(f.to)];
    const [pa, pb] = [map.parts.find((p) => p.id === f.from), map.parts.find((p) => p.id === f.to)];
    const ends = {
      a: la ? centreOf(rectOf(la)) : (pa?.anchor ?? { x: 0, y: 0 }),
      b: lb ? centreOf(rectOf(lb)) : (pb?.anchor ?? { x: 0, y: 0 }),
    };
    return routeOf(f, ends, { ...(la ? { a: rectOf(la) } : {}), ...(lb ? { b: rectOf(lb) } : {}) });
  });
  const flowLabels = placeLabels(
    routes
      .filter((r) => r.flow.label !== "")
      .map((r) => ({ text: r.flow.label, at: { x: r.mid.x, y: r.mid.y + 4 } })),
    placed.map(rectOf),
    opts.bounds,
  );
  return [
    h(
      "g",
      {},
      parts.map((p) => partNode(p, focusOf(p.stage, map.step))),
    ),
    h(
      "g",
      {},
      routes.map((r) =>
        flowNode(r, focusOf(r.flow.stage, map.step), opts.motion && map.step !== undefined),
      ),
    ),
    h(
      "g",
      {},
      [...placed, ...flowLabels].map((l) => haloText(l.x, l.y, l.text, color("ink"))),
    ),
  ];
}
