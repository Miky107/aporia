import { h, type VNode } from "../../vdom/index.js";
import { color, SURFACE } from "../shared/tones.js";
import { pointAlong, type Pt } from "./geometry.js";
import type { Flow } from "./model.js";

/** Seconds a particle takes to run the whole path. */
const FLOW_SECONDS = 2.4;
const HEAD = 4.5;
const DOT_R = 2.6;

const r2 = (n: number): string => String(Math.round(n * 100) / 100);

/** O(1) A small filled arrowhead at `p` pointing along `angle`. */
function head(p: Pt, angle: number, fill: string): VNode {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const tip = { x: p.x + dx * HEAD, y: p.y + dy * HEAD };
  const a = {
    x: p.x - dx * HEAD * 0.7 - dy * HEAD * 0.75,
    y: p.y - dy * HEAD * 0.7 + dx * HEAD * 0.75,
  };
  const b = {
    x: p.x - dx * HEAD * 0.7 + dy * HEAD * 0.75,
    y: p.y - dy * HEAD * 0.7 - dx * HEAD * 0.75,
  };
  return h("path", {
    d: `M${r2(tip.x)},${r2(tip.y)}L${r2(a.x)},${r2(a.y)}L${r2(b.x)},${r2(b.y)}Z`,
    fill,
    stroke: SURFACE,
    "stroke-width": 0.8,
  });
}

const polyD = (poly: readonly Pt[]): string =>
  poly.map((p, i) => `${i === 0 ? "M" : "L"}${r2(p.x)},${r2(p.y)}`).join("");

/** O(count) A particle running the path forever, staggered so `count` of them are spaced evenly. */
const particle = (d: string, i: number, count: number, fill: string): VNode =>
  h("circle", { r: DOT_R, fill, "data-flow": "particle" }, [
    h("animateMotion", {
      dur: `${String(FLOW_SECONDS)}s`,
      begin: `${r2((-i * FLOW_SECONDS) / count)}s`,
      repeatCount: "indefinite",
      path: d,
    }),
  ]);

/**
 * O(V + count) Direction arrows spaced along a pixel path, plus moving particles when motion is
 * allowed; the arrows alone carry the direction under reduced motion.
 */
export function drawFlow(
  flow: Flow,
  path: readonly Pt[],
  o: { readonly key: string; readonly motion: boolean; readonly hot: boolean },
): VNode {
  const poly = flow.reverse ? [...path].reverse() : [...path];
  const fill = color(flow.tone);
  const heads = Array.from({ length: flow.count }, (_, i) => {
    const { p, angle } = pointAlong(poly, (i + 0.5) / flow.count);
    return head(p, angle, fill);
  });
  const d = polyD(poly);
  const dots = o.motion
    ? Array.from({ length: flow.count }, (_, i) => particle(d, i, flow.count, fill))
    : [];
  return h(
    "g",
    { "data-key": o.key, "data-flow": flow.along, ...(o.hot ? {} : { opacity: 0.85 }) },
    [...heads, ...dots],
  );
}
