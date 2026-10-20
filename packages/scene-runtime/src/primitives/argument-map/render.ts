import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { arrowPath, connect, haloText, midpoint, placeLayers, type Box } from "../shared/boxes.js";
import { charsFitting, ellipsize } from "../shared/ellipsis.js";
import { monoText, uiText } from "../shared/text.js";
import { color, type Tone } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { labelsOf, type MapLabels } from "./degrade.js";
import { buildGraph, type EdgeKind, type MapEdge, type MapNode, type Role } from "./graph.js";

const SIZES = { maxW: 170, maxH: 42, gap: 10 } as const;
const CHAR = 6.1;
const TWO_LINES = 30;

interface EdgeStyle {
  readonly dash: string | undefined;
  readonly tone: Tone;
}

/** Dash pattern and text label per edge kind, so the kind never relies on colour alone. */
const EDGE_STYLE: Readonly<Record<EdgeKind, EdgeStyle>> = {
  support: { dash: undefined, tone: "ink" },
  rebut: { dash: "2 3", tone: "muted" },
};

const ROLE_TONE: Readonly<Record<Role, Tone>> = { claim: "accent", ground: "ink", warrant: "muted", rebuttal: "tension" };

function edgeNode(edge: MapEdge, boxes: ReadonlyMap<string, Box>, labels: MapLabels): VNode[] {
  const a = boxes.get(edge.from);
  const b = boxes.get(edge.to);
  if (!a || !b) return [];
  const style = EDGE_STYLE[edge.kind];
  const segment = connect(a, b);
  const stroke = color(style.tone);
  const mid = midpoint(segment);
  return [
    h("g", { "data-key": `edge:${edge.from}>${edge.to}`, "data-kind": edge.kind }, [
      h("path", { d: arrowPath(segment), fill: "none", stroke, "stroke-width": 1.5, "stroke-dasharray": style.dash }),
      haloText(mid.x, mid.y, labels.relation[edge.kind], stroke),
    ]),
  ];
}

function nodeNode(node: MapNode, box: Box, labels: MapLabels): VNode {
  const tone = color(ROLE_TONE[node.role]);
  const chars = charsFitting(box.w - 12, CHAR);
  const role = node.hidden ? labels.pending : labels.role[node.role];
  const text = node.hidden ? labels.hiddenMark : node.text;
  const two = box.h >= TWO_LINES;
  const lines = [
    ...(two ? [monoText({ x: box.x + 6, y: box.y + 13, "font-size": 9, fill: tone }, ellipsize(role, chars))] : []),
    uiText({ x: box.x + 6, y: box.y + (two ? 29 : box.h / 2 + 4), "font-size": 11 }, ellipsize(two ? text : `${role}: ${text}`, chars)),
  ];
  return h("g", { "data-key": `node:${node.id}`, "data-role": node.role }, [
    h("rect", { x: box.x, y: box.y, width: box.w, height: box.h, rx: 4, fill: "#ffffff", stroke: tone, "stroke-width": node.role === "claim" ? 2.5 : 1.25, "stroke-dasharray": node.hidden ? "4 3" : undefined }),
    ...lines,
  ]);
}

/** O(V+E) Layered Toulmin/argument map: nodes as role-labelled boxes, edges dashed and labelled by kind. */
export function renderArgumentMap(props: Props, ctx: RenderCtx): VNode[] {
  const graph = buildGraph(props);
  const boxes = placeLayers(graph.layering, ctx.width, ctx.height, SIZES);
  const id = asString(props["id"], "");
  const edges = graph.edges.flatMap((e) => edgeNode(e, boxes, labelsOf(ctx.lang)));
  const nodes = graph.nodes.flatMap((n) => {
    const box = boxes.get(n.id);
    return box ? [nodeNode(n, box, labelsOf(ctx.lang))] : [];
  });
  return [h("g", { "data-key": id, "data-primitive": "argument-map", "data-id": id }, [h("g", {}, edges), h("g", {}, nodes)])];
}
