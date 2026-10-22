import { RenderError } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { haloText, type Box } from "../shared/boxes.js";
import { color } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { edgeName, MAX_NODES, neighborsOf, type GEdge, type Graph } from "./graph.js";
import { placeEdgeLabels } from "./labels.js";
import { fitGraph, GAP_MAIN_MIN, type Orientation, type Region } from "./layout.js";
import { NODE_WIDTHS } from "./measure.js";
import { orderLayers } from "./order.js";
import { edgeNode, nodeNode, type Focus } from "./paint.js";
import { pinnedFit, type Fit } from "./pinned.js";
import { planGraph, type Plan } from "./plan.js";
import { ringBoxes, ringChains } from "./ring.js";
import { LOOP, routeGraph, type Route } from "./route.js";

const INK = color("ink");

export interface DrawOptions {
  /** Layouts to try, in order; the first that fits the canvas wins. */
  readonly orientations: readonly Orientation[];
  /** `node`: only the selected node is accented; `neighbors`: its neighbours are accented too. */
  readonly emphasis: "node" | "neighbors";
  /** Height kept free at the bottom of the canvas, for a caption. */
  readonly bottom: number;
}

export { PENDING_OPACITY } from "./paint.js";

export const MARGIN = 12;
/** Clearance kept between an edge label and any node box. */
const LABEL_GAP = 3;

/** O(1) Refuses graphs the primitive cannot show; the degradation ladder takes over. */
function assertDrawable(graph: Graph): void {
  if (graph.nodes.length > MAX_NODES) throw new RenderError(`at most ${String(MAX_NODES)} nodes`);
  const sel = graph.selected;
  if (
    sel !== undefined &&
    !graph.nodes.some((n) => n.id === sel) &&
    edgeNamed(graph, sel) === undefined
  ) {
    throw new RenderError(`selected ${sel} is not a node or an edge`);
  }
}

/** O(E) The edge `name` calls (its id, else `<from>-<to>`); undefined when none does. */
const edgeNamed = (graph: Graph, name: string): GEdge | undefined =>
  graph.edges.find((e) => edgeName(e) === name);

/** O(1) Focus from the step-through: the current stage is accented, later ones are pending, earlier ones plain. */
function stageFocus(stage: number | undefined, step: number | undefined): Focus | undefined {
  if (stage === undefined || step === undefined) return undefined;
  const now = Math.round(step);
  return stage === now ? "selected" : stage > now ? "pending" : "plain";
}

/** O(V+E) The focus of each node: its stage against `step` when both are set, else the selected one and (with `neighbors`) the nodes joined to it. */
function focusOf(graph: Graph, emphasis: DrawOptions["emphasis"]): (id: string) => Focus {
  const stages = new Map(graph.nodes.map((n) => [n.id, n.stage] as const));
  const staged = stepFocus(graph, stages);
  const sel = graph.selected;
  const near =
    sel !== undefined && emphasis === "neighbors" ? neighborsOf(graph, sel) : new Set<string>();
  return (id) => staged(id) ?? (id === sel ? "selected" : near.has(id) ? "neighbor" : "plain");
}

const stepFocus =
  (graph: Graph, stages: ReadonlyMap<string, number | undefined>) =>
  (id: string): Focus | undefined =>
    stageFocus(stages.get(id), graph.step);

function nodesOf(
  graph: Graph,
  plan: Plan,
  boxes: ReadonlyMap<string, Box>,
  focus: (id: string) => Focus,
): VNode[] {
  return graph.nodes.flatMap((node) => {
    const box = boxes.get(node.id);
    const size = plan.sizes.get(node.id);
    return box && size ? [nodeNode(node, box, size, focus(node.id))] : [];
  });
}

/** O(1) Hot when the selection is this edge, or a node at one of its ends (and no edge is selected). */
function touchesSelection(
  edge: GEdge | undefined,
  r: Route,
  sel: string | undefined,
  picked: GEdge | undefined,
): boolean {
  if (sel === undefined) return false;
  if (picked !== undefined) return edge === picked;
  return r.from === sel || r.to === sel;
}

/** O(E) Focus of one edge: its stage against `step` when both are set, else hot when it is (or touches) the selection. */
function edgeFocus(graph: Graph, r: Route, edge: GEdge | undefined): Focus {
  const sel = graph.selected;
  const picked =
    sel === undefined || graph.nodes.some((n) => n.id === sel) ? undefined : edgeNamed(graph, sel);
  return (
    stageFocus(edge?.stage, graph.step) ??
    (touchesSelection(edge, r, sel, picked) ? "selected" : "plain")
  );
}

/** O(V+E) The layers of `graph` with boxes at most `maxW` wide, ordered to cut crossings. */
export function planAt(graph: Graph, maxW?: number): Plan {
  const planned = planGraph(graph, maxW);
  return { ...planned, layers: orderLayers(planned) };
}

/** Advance of the 10px edge-label text, and the clearance on both sides, for the gap a left-to-right label needs. */
const EDGE_CHAR_W = 6.2;
const EDGE_PAD = 10;

/** O(E) Gap between layers that lets every edge label sit on its edge in `orientation`: its width across LR, its height down TB. */
function labelGap(graph: Graph, orientation: Orientation): number {
  if (orientation === "TB") return GAP_MAIN_MIN;
  const longest = Math.max(0, ...graph.edges.map((e) => e.label.length));
  return Math.max(GAP_MAIN_MIN, longest * EDGE_CHAR_W + EDGE_PAD);
}

/** O(W x (V^2 + E)) The widest boxes, in one orientation, whose layers fit with at least `gap` between them. */
function fitIn(
  graph: Graph,
  orientation: Orientation,
  region: Region,
  gap: number,
): { readonly plan: Plan; readonly fit: Fit } | undefined {
  for (const maxW of NODE_WIDTHS[orientation]) {
    const plan = planAt(graph, maxW);
    const layered = fitGraph(plan, [orientation], region, gap);
    if (layered)
      return { plan, fit: { boxes: layered.boxes, chains: plan.chains, tb: orientation === "TB" } };
  }
  return undefined;
}

/**
 * O(W x (V^2 + E)) The first orientation that fits, with room for the edge labels on their edges if it can, else with
 * the tightest gap (the labels then sit in a lane above the row).
 */
function layeredFit(
  graph: Graph,
  orientations: readonly Orientation[],
  region: Region,
): { readonly plan: Plan; readonly fit: Fit } | undefined {
  for (const orientation of orientations) {
    const fitted =
      fitIn(graph, orientation, region, labelGap(graph, orientation)) ??
      fitIn(graph, orientation, region, GAP_MAIN_MIN);
    if (fitted) return fitted;
  }
  return undefined;
}

/**
 * O(W x (V^2 + E)) Layers in the first orientation and box width that fit with room for the edge labels, else with the
 * tightest gap, else a ring (a long cycle); RenderError when nothing does.
 */
function layoutOf(
  graph: Graph,
  orientations: readonly Orientation[],
  region: Region,
): { readonly plan: Plan; readonly fit: Fit } {
  if (region.w <= 0 || region.h <= 0) throw new RenderError("graph does not fit the canvas");
  const given = planAt(graph, NODE_WIDTHS.LR[1]);
  const pinned = pinnedFit(graph, given, region);
  if (pinned) return { plan: given, fit: pinned };
  const layered = layeredFit(graph, orientations, region);
  if (layered) return layered;
  const plan = planAt(graph);
  const ring = ringBoxes(plan, region);
  if (ring) return { plan, fit: { boxes: ring, chains: ringChains(plan), tb: true } };
  throw new RenderError("graph does not fit the canvas");
}

/** O(V) Every node box grown by the clearance an edge label keeps from it. */
function nodeObstacles(graph: Graph, fit: Fit): Box[] {
  return graph.nodes.flatMap((n) => {
    const box = fit.boxes.get(n.id);
    return box
      ? [
          {
            x: box.x - LABEL_GAP,
            y: box.y - LABEL_GAP,
            w: box.w + 2 * LABEL_GAP,
            h: box.h + 2 * LABEL_GAP,
          },
        ]
      : [];
  });
}

/** O(E) The edge each route draws, by its ends. */
const edgeOf = (graph: Graph, r: Route): GEdge | undefined =>
  graph.edges.find((e) => e.from === r.from && e.to === r.to);

/** O(1) The label of an edge, in its tone when it has one (a missing transition reads in tension), else in ink. */
const labelNode = (l: PlacedEdgeLabel): VNode =>
  haloText(l.x, l.y, l.text, l.edge?.tone ? color(l.edge.tone) : INK);

interface PlacedEdgeLabel {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly edge: GEdge | undefined;
}

/** O(E x C x (V + E)) Each edge label beside its own line, off every node, label and line, with the edge it names. */
function edgeLabels(
  graph: Graph,
  routes: readonly Route[],
  fit: Fit,
  bounds: Box,
): PlacedEdgeLabel[] {
  const labelled = routes.filter((r) => r.label !== "");
  const specs = labelled.map((r) => ({ text: r.label, at: r.at, normal: r.normal }));
  const lines = routes.map((r) => r.line);
  const placed = placeEdgeLabels(specs, nodeObstacles(graph, fit), bounds, lines);
  return placed.flatMap((l, i) => {
    const r = labelled[i];
    return l && r ? [{ ...l, edge: edgeOf(graph, r) }] : [];
  });
}

/** O(V+E) The edges, nodes and edge labels of a graph as authored, else in the first orientation that fits, else on a ring; RenderError when nothing fits. */
export function drawGraph(graph: Graph, ctx: RenderCtx, opts: DrawOptions): VNode[] {
  assertDrawable(graph);
  const inset = MARGIN + (graph.edges.some((e) => e.from === e.to) ? LOOP : 0);
  const region = {
    x: inset,
    y: inset,
    w: ctx.width - 2 * inset,
    h: ctx.height - 2 * inset - opts.bottom,
  };
  const { plan, fit } = layoutOf(graph, opts.orientations, region);
  const routes = routeGraph(graph, fit.chains, fit.boxes, fit.tb);
  const bounds = {
    x: MARGIN,
    y: MARGIN,
    w: ctx.width - 2 * MARGIN,
    h: ctx.height - 2 * MARGIN - opts.bottom,
  };
  const motion = graph.step !== undefined && !ctx.reducedMotion;
  const edges = routes.map((r) => {
    const edge = edgeOf(graph, r);
    return edgeNode(r, edge, edgeFocus(graph, r, edge), motion);
  });
  return [
    h("g", {}, edges),
    h("g", {}, nodesOf(graph, plan, fit.boxes, focusOf(graph, opts.emphasis))),
    h("g", {}, edgeLabels(graph, routes, fit, bounds).map(labelNode)),
  ];
}
