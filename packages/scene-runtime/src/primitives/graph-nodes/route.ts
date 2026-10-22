import { round } from "../../vdom/index.js";
import type { Box } from "../shared/boxes.js";
import type { GEdge, Graph } from "./graph.js";
import type { Chain } from "./plan.js";

export interface Pt {
  readonly x: number;
  readonly y: number;
}

export interface Route {
  readonly from: string;
  readonly to: string;
  readonly label: string;
  /** Path of the edge body. */
  readonly d: string;
  /** Open arrowhead at `to`; empty for undirected edges. */
  readonly head: string;
  /** Where the label is centred. */
  readonly at: Pt;
  /** Unit normal of the line at `at`, pointing to the side a label prefers (outside a bow or a loop, else up or right). */
  readonly normal: Pt;
  /** The line as a polyline, close enough for keeping labels off it. */
  readonly line: readonly Pt[];
}

/** Depth of a self-loop on the back side of its node; the layout keeps this much room clear. */
export const LOOP = 20;
const BEND = 14;
const HEAD = 7;
const SPREAD = 0.45;
const ZERO: Pt = { x: 0, y: 0 };

interface Shape {
  readonly d: string;
  /** The control point the end is approached from. */
  readonly tip: Pt;
  readonly end: Pt;
  readonly at: Pt;
  readonly normal: Pt;
  readonly line: readonly Pt[];
}

/** O(1) The unit normal of the direction `a -> b`, turned to point up (or right on a vertical line). */
export function upNormal(a: Pt, b: Pt): Pt {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const n = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
  const flip = n.y > 1e-6 || (Math.abs(n.y) <= 1e-6 && n.x < 0);
  return flip ? { x: -n.x, y: -n.y } : n;
}

/** O(k) Points of the quadratic `p0 c p1` at k + 1 even steps. */
function quadPoints(p0: Pt, c: Pt, p1: Pt, k = 8): Pt[] {
  return Array.from({ length: k + 1 }, (_, i) => {
    const t = i / k;
    const u = 1 - t;
    return {
      x: u * u * p0.x + 2 * u * t * c.x + t * t * p1.x,
      y: u * u * p0.y + 2 * u * t * c.y + t * t * p1.y,
    };
  });
}

interface Geometry {
  readonly boxes: ReadonlyMap<string, Box>;
  readonly tb: boolean;
}

const f = (n: number): string => String(round(n));
const pt = (p: Pt): string => `${f(p.x)} ${f(p.y)}`;
const keyOf = (from: string, to: string): string => `${from}\u0000${to}`;
const midOf = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const centerOf = (b: Box): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** O(1) Where the ray from the centre of `b` towards `t` leaves its border. */
export function anchorOn(b: Box, t: Pt): Pt {
  const c = centerOf(b);
  const dx = t.x - c.x;
  const dy = t.y - c.y;
  const sx = dx === 0 ? Infinity : b.w / 2 / Math.abs(dx);
  const sy = dy === 0 ? Infinity : b.h / 2 / Math.abs(dy);
  const k = Math.min(sx, sy);
  const s = Number.isFinite(k) ? k : 0;
  return { x: c.x + dx * s, y: c.y + dy * s };
}

/** O(1) An open arrowhead at `end`, its wings swept back along the direction `tip -> end`. */
export function headOf(tip: Pt, end: Pt): string {
  const angle = Math.atan2(end.y - tip.y, end.x - tip.x);
  const wing = (sign: number): string => {
    const a = angle + sign * SPREAD;
    return pt({ x: end.x - HEAD * Math.cos(a), y: end.y - HEAD * Math.sin(a) });
  };
  return `M${wing(1)}L${pt(end)}L${wing(-1)}`;
}

/** O(n) Catmull-Rom spline through the points, written as cubic segments. */
function splineShape(pts: readonly Pt[]): Shape {
  const at = (i: number): Pt => pts[Math.min(Math.max(i, 0), pts.length - 1)] ?? ZERO;
  let d = `M${pt(at(0))}`;
  let tip = at(0);
  for (let i = 0; i < pts.length - 1; i += 1) {
    const c1 = {
      x: at(i).x + (at(i + 1).x - at(i - 1).x) / 6,
      y: at(i).y + (at(i + 1).y - at(i - 1).y) / 6,
    };
    const c2 = {
      x: at(i + 1).x - (at(i + 2).x - at(i).x) / 6,
      y: at(i + 1).y - (at(i + 2).y - at(i).y) / 6,
    };
    d += `C${pt(c1)} ${pt(c2)} ${pt(at(i + 1))}`;
    tip = c2;
  }
  const mid = Math.floor((pts.length - 1) / 2);
  const normal = upNormal(at(mid - 1), at(mid + 1));
  return { d, tip, end: at(pts.length - 1), at: at(mid), normal, line: pts };
}

function straightShape(p0: Pt, p1: Pt): Shape {
  const line = [p0, p1];
  return {
    d: `M${pt(p0)}L${pt(p1)}`,
    tip: p0,
    end: p1,
    at: midOf(p0, p1),
    normal: upNormal(p0, p1),
    line,
  };
}

/** O(1) A gentle quadratic bow for one direction of a two-way pair; the normal of from->to puts the two directions on opposite sides. */
function bowShape(p0: Pt, p1: Pt): Shape {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy) || 1;
  const m = midOf(p0, p1);
  const normal = { x: -dy / len, y: dx / len };
  const c = { x: m.x + normal.x * BEND, y: m.y + normal.y * BEND };
  const at = { x: (p0.x + 2 * c.x + p1.x) / 4, y: (p0.y + 2 * c.y + p1.y) / 4 };
  return {
    d: `M${pt(p0)}Q${pt(c)} ${pt(p1)}`,
    tip: c,
    end: p1,
    at,
    normal,
    line: quadPoints(p0, c, p1),
  };
}

/**
 * The loop's feet sit in the top-left corner (TB) or the top of the left side (LR), clear of the centre where the
 * incoming edge arrives, so the arrowhead never lands inside the loop.
 */
const FOOT_NEAR = 0.08;
const FOOT_FAR = 0.42;

/** O(1) The two control points and the label anchor of a loop over the top of a box (TB) or its left side (LR). */
function loopPoints(b: Box, tb: boolean): readonly [Pt, Pt, Pt, Pt, Pt] {
  if (tb) {
    const s = { x: b.x + b.w * FOOT_NEAR, y: b.y };
    const e = { x: b.x + b.w * FOOT_FAR, y: b.y };
    return [
      s,
      e,
      { x: s.x, y: b.y - LOOP },
      { x: e.x, y: b.y - LOOP },
      { x: (s.x + e.x) / 2, y: b.y - LOOP - 2 },
    ];
  }
  const s = { x: b.x, y: b.y + b.h * FOOT_NEAR };
  const e = { x: b.x, y: b.y + b.h * FOOT_FAR };
  return [
    s,
    e,
    { x: b.x - LOOP, y: s.y },
    { x: b.x - LOOP, y: e.y },
    { x: b.x - LOOP - 2, y: (s.y + e.y) / 2 },
  ];
}

function loopShape(b: Box, tb: boolean): Shape {
  const [s, e, c1, c2, at] = loopPoints(b, tb);
  const normal = tb ? { x: 0, y: -1 } : { x: -1, y: 0 };
  return {
    d: `M${pt(s)}C${pt(c1)} ${pt(c2)} ${pt(e)}`,
    tip: c2,
    end: e,
    at,
    normal,
    line: [s, c1, c2, e],
  };
}

/** O(V) Path between two boxes through the crossing points between them. */
function pathShape(start: Box, end: Box, mids: readonly Pt[], bent: boolean): Shape {
  const first = centerOf(start);
  const last = centerOf(end);
  const p0 = anchorOn(start, mids[0] ?? last);
  const pn = anchorOn(end, mids[mids.length - 1] ?? first);
  if (mids.length === 0) return bent ? bowShape(p0, pn) : straightShape(p0, pn);
  return splineShape([p0, ...mids, pn]);
}

/** O(V) The route of one edge, or undefined when one of its boxes is missing. */
function routeOf(edge: GEdge, chain: Chain, geo: Geometry, bent: boolean): Route | undefined {
  const ids = chain.reversed ? [...chain.ids].reverse() : chain.ids;
  const boxes = ids.map((id) => geo.boxes.get(id)).filter((b): b is Box => b !== undefined);
  const first = boxes[0];
  const last = boxes[boxes.length - 1];
  if (first === undefined || last === undefined || boxes.length !== ids.length) return undefined;
  const shape =
    edge.from === edge.to
      ? loopShape(first, geo.tb)
      : pathShape(first, last, boxes.slice(1, -1).map(centerOf), bent);
  return {
    from: edge.from,
    to: edge.to,
    label: edge.label,
    d: shape.d,
    head: edge.directed ? headOf(shape.tip, shape.end) : "",
    at: shape.at,
    normal: shape.normal,
    line: shape.line,
  };
}

/** O(E) Routes of the edges in edge order; a two-way pair bows apart, a self-loop sits on the back side. */
export function routeGraph(
  graph: Graph,
  chains: readonly Chain[],
  boxes: ReadonlyMap<string, Box>,
  tb: boolean,
): Route[] {
  const pairs = new Set(graph.edges.map((e) => keyOf(e.from, e.to)));
  const geo: Geometry = { boxes, tb };
  return graph.edges.flatMap((edge, i) => {
    const chain = chains[i];
    if (chain === undefined) return [];
    const bent = edge.from !== edge.to && pairs.has(keyOf(edge.to, edge.from));
    const route = routeOf(edge, chain, geo, bent);
    return route ? [route] : [];
  });
}
