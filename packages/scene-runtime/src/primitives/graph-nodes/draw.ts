import { RenderError } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { haloText, type Box } from "../shared/boxes.js";
import { uiText } from "../shared/text.js";
import { ACCENT_SOFT, color, SURFACE } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { MAX_NODES, neighborsOf, type Graph, type NodeInput } from "./graph.js";
import { placeLabels } from "./labels.js";
import { fitGraph, type Orientation, type Region } from "./layout.js";
import { LINE_H, type Sized } from "./measure.js";
import { orderLayers } from "./order.js";
import { planGraph, type Chain, type Plan } from "./plan.js";
import { ringBoxes, ringChains } from "./ring.js";
import { LOOP, routeGraph, type Route } from "./route.js";

export interface DrawOptions {
  /** Layouts to try, in order; the first that fits the canvas wins. */
  readonly orientations: readonly Orientation[];
  /** `node`: only the selected node is accented; `neighbors`: its neighbours are accented too. */
  readonly emphasis: "node" | "neighbors";
  /** Height kept free at the bottom of the canvas, for a caption. */
  readonly bottom: number;
}

type Focus = "selected" | "neighbor" | "plain" | "pending";

/** Opacity of a node or edge whose stage has not come yet. */
const PENDING_OPACITY = 0.3;

export const MARGIN = 12;
/** Clearance kept between an edge label and any node box. */
const LABEL_GAP = 3;
const INK = color("ink");
const ACCENT = color("accent");
const SELECT_FILL = ACCENT_SOFT;
const WHITE = SURFACE;

/** O(1) Refuses graphs the primitive cannot show; the degradation ladder takes over. */
function assertDrawable(graph: Graph): void {
  if (graph.nodes.length > MAX_NODES) throw new RenderError(`at most ${String(MAX_NODES)} nodes`);
  if (graph.selected !== undefined && !graph.nodes.some((n) => n.id === graph.selected)) {
    throw new RenderError(`selected ${graph.selected} is not a node`);
  }
}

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

function frameOf(
  node: NodeInput,
  focus: Focus,
): { readonly stroke: string; readonly width: number; readonly fill: string } {
  if (focus === "selected") return { stroke: ACCENT, width: 2.5, fill: SELECT_FILL };
  if (focus === "neighbor") return { stroke: ACCENT, width: 1.5, fill: WHITE };
  if (focus === "pending") return { stroke: color("muted"), width: 1, fill: WHITE };
  return { stroke: color(node.tone), width: 1.25, fill: WHITE };
}

/** O(L) The label lines centred in their box. */
function textOf(box: Box, lines: readonly string[]): VNode[] {
  const first = box.y + box.h / 2 - ((lines.length - 1) * LINE_H) / 2 + 4;
  return lines.map((line, i) =>
    uiText({ x: box.x + box.w / 2, y: first + i * LINE_H, "text-anchor": "middle" }, line),
  );
}

/** O(L) One node: a rounded box (double for accepting states), its text, keyed and marked with its focus. */
function nodeNode(node: NodeInput, box: Box, size: Sized, focus: Focus): VNode {
  const style = frameOf(node, focus);
  const ring = node.ring
    ? [
        h("rect", {
          x: box.x - 3,
          y: box.y - 3,
          width: box.w + 6,
          height: box.h + 6,
          rx: 6,
          fill: "none",
          stroke: style.stroke,
          "stroke-width": 1,
        }),
      ]
    : [];
  const body = h("rect", {
    x: box.x,
    y: box.y,
    width: box.w,
    height: box.h,
    rx: 4,
    fill: style.fill,
    stroke: style.stroke,
    "stroke-width": style.width,
  });
  const dim = focus === "pending" ? { opacity: PENDING_OPACITY } : {};
  return h("g", { "data-key": `node:${node.id}`, "data-state": focus, ...dim }, [
    ...ring,
    body,
    ...textOf(box, size.lines),
  ]);
}

/** Seconds a token takes to run along the edge of the current stage. */
const FLOW_SECONDS = 1.6;
const FLOW_R = 3.5;

/** O(1) A token running along the edge of the current stage, the flow of a step-through; none under reduced motion. */
function flowToken(r: Route, focus: Focus, motion: boolean): VNode[] {
  if (!motion || focus !== "selected" || r.head === "") return [];
  const motionNode = h("animateMotion", {
    dur: `${String(FLOW_SECONDS)}s`,
    repeatCount: "indefinite",
    path: r.d,
  });
  return [h("circle", { r: FLOW_R, fill: ACCENT, "data-flow": "token" }, [motionNode])];
}

/** O(1) One edge: its path, and an arrowhead when directed; edges touching the selection are accented. */
function edgeNode(r: Route, focus: Focus, motion = false): VNode {
  const hot = focus === "selected";
  const stroke = hot ? ACCENT : INK;
  const width = hot ? 1.75 : 1.25;
  const dim = focus === "pending" ? { opacity: PENDING_OPACITY } : {};
  const head =
    r.head === "" ? [] : [h("path", { d: r.head, fill: "none", stroke, "stroke-width": width })];
  return h("g", { "data-key": `edge:${r.from}>${r.to}`, "data-state": focus, ...dim }, [
    h("path", { d: r.d, fill: "none", stroke, "stroke-width": width }),
    ...head,
    ...flowToken(r, focus, motion),
  ]);
}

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

/** O(E) Focus of one edge: its stage against `step` when both are set, else hot when it touches the selection. */
function edgeFocus(graph: Graph, r: Route, sel: string | undefined): Focus {
  const stage = graph.edges.find((e) => e.from === r.from && e.to === r.to)?.stage;
  return (
    stageFocus(stage, graph.step) ??
    (sel !== undefined && (r.from === sel || r.to === sel) ? "selected" : "plain")
  );
}

interface Fit {
  readonly boxes: ReadonlyMap<string, Box>;
  readonly chains: readonly Chain[];
  readonly tb: boolean;
}

/** O(V^2 + E) Layers in the first orientation that fits, else a ring (a long cycle); RenderError when neither does. */
function layoutOf(plan: Plan, orientations: readonly Orientation[], region: Region): Fit {
  if (region.w <= 0 || region.h <= 0) throw new RenderError("graph does not fit the canvas");
  const layered = fitGraph(plan, orientations, region);
  if (layered)
    return { boxes: layered.boxes, chains: plan.chains, tb: layered.orientation === "TB" };
  const ring = ringBoxes(plan, region);
  if (ring) return { boxes: ring, chains: ringChains(plan), tb: true };
  throw new RenderError("graph does not fit the canvas");
}

/** O(V+E) The edges, nodes and edge labels of a graph in the first orientation that fits, else on a ring; RenderError when nothing fits. */
export function drawGraph(graph: Graph, ctx: RenderCtx, opts: DrawOptions): VNode[] {
  assertDrawable(graph);
  const planned = planGraph(graph);
  const plan: Plan = { ...planned, layers: orderLayers(planned) };
  const inset = MARGIN + (graph.edges.some((e) => e.from === e.to) ? LOOP : 0);
  const region = {
    x: inset,
    y: inset,
    w: ctx.width - 2 * inset,
    h: ctx.height - 2 * inset - opts.bottom,
  };
  const fit = layoutOf(plan, opts.orientations, region);
  const routes = routeGraph(graph, fit.chains, fit.boxes, fit.tb);
  const sel = graph.selected;
  const bounds = {
    x: MARGIN,
    y: MARGIN,
    w: ctx.width - 2 * MARGIN,
    h: ctx.height - 2 * MARGIN - opts.bottom,
  };
  const obstacles = graph.nodes.flatMap((n) => {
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
  const specs = routes.flatMap((r) => (r.label === "" ? [] : [{ text: r.label, at: r.at }]));
  const labels = placeLabels(specs, obstacles, bounds);
  return [
    h(
      "g",
      {},
      routes.map((r) =>
        edgeNode(r, edgeFocus(graph, r, sel), graph.step !== undefined && !ctx.reducedMotion),
      ),
    ),
    h("g", {}, nodesOf(graph, plan, fit.boxes, focusOf(graph, opts.emphasis))),
    h(
      "g",
      {},
      labels.map((l) => haloText(l.x, l.y, l.text, INK)),
    ),
  ];
}
