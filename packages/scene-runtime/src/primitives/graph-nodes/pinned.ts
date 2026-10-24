import type { Box } from "../shared/boxes.js";
import { boxHitsStroke } from "../shared/hit.js";
import { centerOf } from "./route.js";
import type { Graph } from "./graph.js";
import type { Region } from "./layout.js";
import { ZERO_SIZE } from "./measure.js";
import type { Chain, Plan } from "./plan.js";

/** Boxes of every node (and dummy), the run of nodes each edge passes, and whether the flow runs top to bottom. */
export interface Fit {
  readonly boxes: ReadonlyMap<string, Box>;
  readonly chains: readonly Chain[];
  readonly tb: boolean;
}

const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(Math.max(v, lo), Math.max(lo, hi));

/** O(1) A box of `w` x `h` centred on the share `at` of the region, kept inside it. */
function boxAt(
  at: { readonly x: number; readonly y: number },
  size: { w: number; h: number },
  region: Region,
): Box {
  const cx = region.x + at.x * region.w;
  const cy = region.y + at.y * region.h;
  return {
    x: clamp(cx - size.w / 2, region.x, region.x + region.w - size.w),
    y: clamp(cy - size.h / 2, region.y, region.y + region.h - size.h),
    w: size.w,
    h: size.h,
  };
}

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** O(V^2) True when no two boxes overlap. */
function apart(boxes: readonly Box[]): boolean {
  return boxes.every((a, i) => boxes.slice(i + 1).every((b) => !overlaps(a, b)));
}

/** O(EV) Whether authored straight edges avoid unrelated node boxes. */
function clearEdges(graph: Graph, boxes: ReadonlyMap<string, Box>): boolean {
  const all = [...boxes];
  return graph.edges.every((edge) => {
    const from = boxes.get(edge.from);
    const to = boxes.get(edge.to);
    if (!from || !to) return false;
    const stroke = [centerOf(from), centerOf(to)] as const;
    return all.every(
      ([id, box]) =>
        id === edge.from ||
        id === edge.to ||
        !boxHitsStroke(
          { left: box.x, top: box.y, right: box.x + box.w, bottom: box.y + box.h },
          stroke,
        ),
    );
  });
}

/**
 * O(V^2 + EV) The authored arrangement: when every node has a given `x`/`y`, each box is centred there (inside the
 * region) and every edge runs straight between its ends; undefined when a node has none, boxes overlap or an edge crosses an unrelated node, so
 * the automatic layout takes over. The flow counts as top to bottom when the nodes spread more down than across.
 */
export function pinnedFit(graph: Graph, plan: Plan, region: Region): Fit | undefined {
  if (graph.nodes.length === 0 || graph.nodes.some((n) => n.at === undefined)) return undefined;
  const boxes = new Map<string, Box>();
  for (const n of graph.nodes) {
    if (n.at) boxes.set(n.id, boxAt(n.at, plan.sizes.get(n.id) ?? ZERO_SIZE, region));
  }
  if (!apart([...boxes.values()]) || !clearEdges(graph, boxes)) return undefined;
  const xs = graph.nodes.map((n) => n.at?.x ?? 0);
  const ys = graph.nodes.map((n) => n.at?.y ?? 0);
  const spread = (v: number[]): number => Math.max(...v) - Math.min(...v);
  const tb = spread(ys) * region.h > spread(xs) * region.w;
  const chains = graph.edges.map((e) => ({
    from: e.from,
    to: e.to,
    ids: [e.from, e.to],
    reversed: false,
  }));
  return { boxes, chains, tb };
}
