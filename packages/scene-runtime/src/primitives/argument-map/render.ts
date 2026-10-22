import { asString, type Props } from "../../props/read.js";
import { h, round, type VNode } from "../../vdom/index.js";
import { arrowPath, type Box, type Segment } from "../shared/boxes.js";
import { charsFitting, ellipsize } from "../shared/ellipsis.js";
import { monoText, uiText } from "../shared/text.js";
import {
  ACCENT_SOFT,
  color,
  GRID_LINE,
  SURFACE,
  TEXT_INK,
  TEXT_MUTED,
  themed,
} from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { labelsOf, type MapLabels } from "./degrade.js";
import { buildGraph, type MapEdge, type MapNode, type Role } from "./graph.js";
import { BODY_SIZE, INSET, lanesOf, placeMap, TEXT_LINE, TITLE_Y, type Placed } from "./layout.js";
import { link, reversed } from "./links.js";

interface Look {
  readonly fill: string;
  readonly stroke: string;
  readonly width: number;
  readonly dash: string | undefined;
}

const SLOT_DASH = "5 4";
/** Fill and outline per role, after the Toulmin figure: the claim tinted, the warrant on a soft ground, rebuttals dashed coral. */
const ROLE_LOOK: Readonly<Record<Role, Look>> = {
  claim: { fill: ACCENT_SOFT, stroke: color("accent"), width: 1.5, dash: undefined },
  ground: { fill: SURFACE, stroke: GRID_LINE, width: 1.5, dash: undefined },
  warrant: { fill: themed("surface-2", "#f3f5f7"), stroke: GRID_LINE, width: 1.5, dash: undefined },
  rebuttal: { fill: SURFACE, stroke: color("tension"), width: 1.25, dash: SLOT_DASH },
};
/** Average advance of the 10.5px letter-spaced mono role title. */
const TITLE_CHAR = 7.4;
/** Distance between the first body baseline and the box top. */
const BODY_TOP = 40;

/** An unwritten or hidden piece: an open dashed slot that keeps its role title. */
const isOpen = (node: MapNode): boolean => node.hidden || node.text === "";

/** The text a node shows: its own, `?` while hidden, or the pending word when the spec leaves it unwritten. */
const shownText = (node: MapNode, labels: MapLabels): string =>
  node.hidden ? labels.hiddenMark : node.text === "" ? labels.pending : node.text;

/** Stroke and dash per edge, so the relation never relies on colour alone: rebuttals dashed coral, warrants dashed grey. */
function edgeLook(
  edge: MapEdge,
  roles: ReadonlyMap<string, Role>,
): { stroke: string; dash: string | undefined } {
  if (edge.kind === "rebut") return { stroke: color("tension"), dash: "4 3" };
  return roles.get(edge.from) === "warrant"
    ? { stroke: color("muted"), dash: "3 3" }
    : { stroke: TEXT_MUTED, dash: undefined };
}

const lineOf = (s: Segment): string =>
  `M${String(round(s.x1))} ${String(round(s.y1))}L${String(round(s.x2))} ${String(round(s.y2))}`;

/** A solid arrowhead at the end of a connector, so a dashed line still ends in a whole head. */
function headOf(s: Segment): string {
  const len = Math.max(Math.hypot(s.x2 - s.x1, s.y2 - s.y1), 1);
  const t = Math.min(1 / len, 1);
  return arrowPath({
    x1: s.x2 - (s.x2 - s.x1) * t,
    y1: s.y2 - (s.y2 - s.y1) * t,
    x2: s.x2,
    y2: s.y2,
  });
}

/** O(E) Arrows between the boxes; a pair of opposite edges is one connector with a head at each end. */
function edgeNodes(
  edges: readonly MapEdge[],
  placed: ReadonlyMap<string, Placed>,
  roles: ReadonlyMap<string, Role>,
  labels: MapLabels,
): VNode[] {
  const keys = new Set(edges.map((e) => `${e.from}>${e.to}`));
  const drawn = new Set<string>();
  return edges.flatMap((edge) => {
    const a = placed.get(edge.from)?.box;
    const b = placed.get(edge.to)?.box;
    if (!a || !b || drawn.has(`${edge.to}>${edge.from}`) || drawn.has(`${edge.from}>${edge.to}`))
      return [];
    drawn.add(`${edge.from}>${edge.to}`);
    const segment = link(a, b);
    const both = keys.has(`${edge.to}>${edge.from}`);
    const look = edgeLook(edge, roles);
    return [
      h(
        "g",
        {
          "data-key": `edge:${edge.from}>${edge.to}`,
          "data-kind": edge.kind,
          "data-both": both ? "true" : undefined,
        },
        [
          h("title", {}, [labels.relation[edge.kind]]),
          h("path", {
            d: lineOf(segment),
            fill: "none",
            stroke: look.stroke,
            "stroke-width": 1.5,
            "stroke-dasharray": look.dash,
          }),
          h("path", {
            d: both ? `${headOf(segment)}${headOf(reversed(segment))}` : headOf(segment),
            fill: "none",
            stroke: look.stroke,
            "stroke-width": 1.5,
          }),
        ],
      ),
    ];
  });
}

/** Uppercase mono role title at the top left, and the wrapped body centred under it (muted in an open slot). */
function boxText(node: MapNode, title: string, at: Placed): VNode[] {
  const { box, lines } = at;
  const heading = monoText(
    {
      x: box.x + INSET,
      y: box.y + TITLE_Y,
      "font-size": 10.5,
      "font-weight": 600,
      "letter-spacing": 1,
      fill: node.role === "rebuttal" ? color("tension") : TEXT_MUTED,
    },
    ellipsize(title.toUpperCase(), charsFitting(box.w - 2 * INSET, TITLE_CHAR)),
  );
  const fill = isOpen(node) ? TEXT_MUTED : TEXT_INK;
  const body = lines.map((line, i) =>
    uiText(
      {
        x: box.x + box.w / 2,
        y: box.y + BODY_TOP + TEXT_LINE * i,
        "text-anchor": "middle",
        "font-size": BODY_SIZE,
        fill,
      },
      line,
    ),
  );
  return [heading, ...body];
}

function boxRect(node: MapNode, box: Box): VNode {
  const look = ROLE_LOOK[node.role];
  const open = isOpen(node);
  return h("rect", {
    x: box.x,
    y: box.y,
    width: box.w,
    height: box.h,
    rx: 8,
    fill: open ? SURFACE : look.fill,
    stroke: open && node.role !== "rebuttal" ? color("muted") : look.stroke,
    "stroke-width": look.width,
    "stroke-dasharray": open ? SLOT_DASH : look.dash,
  });
}

/** One piece: its box first (callouts anchor on it), the full text in the tooltip, then title and body. */
function nodeNode(node: MapNode, at: Placed, labels: MapLabels): VNode {
  return h(
    "g",
    {
      "data-key": `node:${node.id}`,
      "data-role": node.role,
      "data-open": isOpen(node) ? "true" : undefined,
    },
    [
      boxRect(node, at.box),
      h("title", {}, [shownText(node, labels)]),
      ...boxText(node, labels.role[node.role], at),
    ],
  );
}

/** O(V+E) Toulmin argument map: role-titled boxes that grow with their wrapped text, in lanes, with arrows by relation. */
export function renderArgumentMap(props: Props, ctx: RenderCtx): VNode[] {
  const graph = buildGraph(props);
  const labels = labelsOf(ctx.locale);
  const texts = new Map(graph.nodes.map((n) => [n.id, shownText(n, labels)] as const));
  const claim = graph.nodes.find((n) => n.role === "claim")?.id ?? "";
  const placed = placeMap(lanesOf(graph.nodes, graph.edges), texts, {
    width: ctx.width,
    height: ctx.height,
    claim,
  });
  const roles = new Map(graph.nodes.map((n) => [n.id, n.role] as const));
  const id = asString(props["id"], "");
  const nodes = graph.nodes.flatMap((n) => {
    const at = placed.get(n.id);
    return at ? [nodeNode(n, at, labels)] : [];
  });
  return [
    h("g", { "data-key": id, "data-primitive": "argument-map", "data-id": id }, [
      h("g", {}, edgeNodes(graph.edges, placed, roles, labels)),
      h("g", {}, nodes),
    ]),
  ];
}
