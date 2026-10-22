import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { arrowPath, connect, haloText, type Box } from "../shared/boxes.js";
import { ellipsize } from "../shared/ellipsis.js";
import { monoText, uiText } from "../shared/text.js";
import { color, SURFACE, type Tone } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { labelsOf, type MapLabels } from "./degrade.js";
import { labelBox, edgeLabelAt, type Rect } from "./edge-labels.js";
import { buildGraph, type EdgeKind, type MapEdge, type MapNode, type Role } from "./graph.js";
import { bodyLines, FULL_MIN_H, innerChars, placeMap, TEXT_LINE, TEXT_TOP } from "./layout.js";

interface EdgeStyle {
  readonly dash: string | undefined;
  readonly tone: Tone;
}

/** Dash pattern and text label per edge kind, so the kind never relies on colour alone. */
const EDGE_STYLE: Readonly<Record<EdgeKind, EdgeStyle>> = {
  support: { dash: undefined, tone: "ink" },
  rebut: { dash: "2 3", tone: "muted" },
};

const ROLE_TONE: Readonly<Record<Role, Tone>> = {
  claim: "accent",
  ground: "ink",
  warrant: "muted",
  rebuttal: "tension",
};

/** O(E) Arrows with their relation labels; each label sits clear of every box and of the labels placed before it. */
function edgeNodes(
  edges: readonly MapEdge[],
  boxes: ReadonlyMap<string, Box>,
  labels: MapLabels,
): VNode[] {
  const obstacles: Rect[] = [...boxes.values()];
  return edges.flatMap((edge) => {
    const a = boxes.get(edge.from);
    const b = boxes.get(edge.to);
    if (!a || !b) return [];
    const style = EDGE_STYLE[edge.kind];
    const stroke = color(style.tone);
    const segment = connect(a, b);
    const text = labels.relation[edge.kind];
    const at = edgeLabelAt(segment, text, obstacles);
    obstacles.push(labelBox(at.x, at.y, text));
    return [
      h("g", { "data-key": `edge:${edge.from}>${edge.to}`, "data-kind": edge.kind }, [
        h("path", {
          d: arrowPath(segment),
          fill: "none",
          stroke,
          "stroke-width": 1.5,
          "stroke-dasharray": style.dash,
        }),
        haloText(at.x, at.y, text, stroke),
      ]),
    ];
  });
}

/** O(1) Text inside a box: the role over its wrapped lines when the box is full, else one line of `role: text`. */
function boxText(role: string, body: string, box: Box, tone: string): VNode[] {
  if (box.h < FULL_MIN_H) {
    return [
      uiText(
        { x: box.x + 6, y: box.y + box.h / 2 + 4, "font-size": 11 },
        ellipsize(`${role}: ${body}`, innerChars(box.w)),
      ),
    ];
  }
  const lines = bodyLines(body, box.w, box.h).map((line, i) =>
    uiText({ x: box.x + 6, y: box.y + TEXT_TOP + TEXT_LINE * i, "font-size": 11 }, line),
  );
  return [
    monoText(
      { x: box.x + 6, y: box.y + 12, "font-size": 9, fill: tone },
      ellipsize(role, innerChars(box.w)),
    ),
    ...lines,
  ];
}

function nodeNode(node: MapNode, box: Box, labels: MapLabels): VNode {
  const tone = color(ROLE_TONE[node.role]);
  const role = node.hidden ? labels.pending : labels.role[node.role];
  const body = node.hidden ? labels.hiddenMark : node.text;
  return h("g", { "data-key": `node:${node.id}`, "data-role": node.role }, [
    h("rect", {
      x: box.x,
      y: box.y,
      width: box.w,
      height: box.h,
      rx: 4,
      fill: SURFACE,
      stroke: tone,
      "stroke-width": node.role === "claim" ? 2.5 : 1.25,
      "stroke-dasharray": node.hidden ? "4 3" : undefined,
    }),
    ...boxText(role, body, box, tone),
  ]);
}

/** O(V+E) Layered Toulmin/argument map: nodes as role-labelled boxes sized to their text, edges dashed and labelled by kind. */
export function renderArgumentMap(props: Props, ctx: RenderCtx): VNode[] {
  const graph = buildGraph(props);
  const labels = labelsOf(ctx.locale);
  const texts = new Map(
    graph.nodes.map((n) => [n.id, n.hidden ? labels.hiddenMark : n.text] as const),
  );
  const boxes = placeMap(graph.layering, ctx.width, ctx.height, texts);
  const id = asString(props["id"], "");
  const edges = edgeNodes(graph.edges, boxes, labels);
  const nodes = graph.nodes.flatMap((n) => {
    const box = boxes.get(n.id);
    return box ? [nodeNode(n, box, labels)] : [];
  });
  return [
    h("g", { "data-key": id, "data-primitive": "argument-map", "data-id": id }, [
      h("g", {}, edges),
      h("g", {}, nodes),
    ]),
  ];
}
