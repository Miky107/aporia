import type { Pt } from "../assembly/geometry.js";
import type { Box } from "../shared/boxes.js";
import type { VChild, VNode } from "../../vdom/index.js";

/** Where a piece of a drawn structure sits, as a callout's leader needs it. */
export interface DrawnPiece {
  /** End of the leader: the right edge of a node, or the middle of an edge. */
  readonly anchor: Pt;
  /** Drawn faded: a stage not reached yet. */
  readonly dim: boolean;
}

const isNode = (child: VChild): child is VNode => typeof child !== "string";
const num = (node: VNode, name: string): number => Number(node.attrs[name] ?? 0);
const NUMBER = /-?\d*\.?\d+(?:e-?\d+)?/gi;

/** O(n) The x, y pairs of a `points` list or of path data with absolute commands. */
function pairsOf(source: string): Pt[] {
  const values = (source.match(NUMBER) ?? []).map(Number);
  return Array.from({ length: Math.floor(values.length / 2) }, (_, k) => ({
    x: values[2 * k] ?? 0,
    y: values[2 * k + 1] ?? 0,
  }));
}

/** O(n) The box around some points; undefined for none. */
function boxAround(points: readonly Pt[]): Box | undefined {
  if (points.length === 0) return undefined;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** The box of one shape, by tag; text, titles and groups have none of their own. */
const SHAPE_BOX: Readonly<Record<string, (n: VNode) => Box | undefined>> = {
  rect: (n) => ({ x: num(n, "x"), y: num(n, "y"), w: num(n, "width"), h: num(n, "height") }),
  circle: (n) => {
    const r = num(n, "r");
    return { x: num(n, "cx") - r, y: num(n, "cy") - r, w: 2 * r, h: 2 * r };
  },
  ellipse: (n) => {
    const rx = num(n, "rx");
    const ry = num(n, "ry");
    return { x: num(n, "cx") - rx, y: num(n, "cy") - ry, w: 2 * rx, h: 2 * ry };
  },
  polygon: (n) => boxAround(pairsOf(String(n.attrs["points"] ?? ""))),
  path: (n) => boxAround(pairsOf(String(n.attrs["d"] ?? ""))),
};

/** Shapes tried in this order for a node's body: the first found is its box. */
const BODY_ORDER = ["rect", "circle", "ellipse", "polygon", "path"] as const;

/** O(subtree) Every element of a subtree, depth first. */
const walk = (node: VNode): VNode[] => [node, ...node.children.filter(isNode).flatMap(walk)];

/** O(subtree) The box of a piece's body: its first rect, else circle, ellipse, polygon or path. */
function bodyBox(group: VNode): Box | undefined {
  const all = walk(group);
  for (const tag of BODY_ORDER) {
    const shape = all.find((n) => n.tag === tag);
    if (shape) return SHAPE_BOX[tag]?.(shape);
  }
  return undefined;
}

/** O(path) The middle of an edge's line (between its two middle vertices), where a leader to the edge lands. */
function edgeMiddle(group: VNode): Pt | undefined {
  const line = walk(group).find((n) => n.tag === "path");
  const points = pairsOf(String(line?.attrs["d"] ?? ""));
  const a = points[Math.floor((points.length - 1) / 2)];
  const b = points[Math.ceil((points.length - 1) / 2)];
  return a && b && { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** O(id) The keys a structure gives a node-like piece (`node:`, `part:` or the bare id). */
const nodeKeys = (piece: string): string[] => [`node:${piece}`, `part:${piece}`, piece];

/** O(id) The keys an edge named `<from>-<to>` may carry, trying every dash (ids may hold dashes themselves). */
const edgeKeys = (piece: string): string[] =>
  [...piece.matchAll(/-/g)].map((m) => {
    const at = m.index;
    return `edge:${piece.slice(0, at)}>${piece.slice(at + 1)}`;
  });

const isDim = (group: VNode): boolean =>
  group.attrs["data-state"] === "pending" || group.attrs["opacity"] !== undefined;

/** O(nodes) The group keyed by one of `keys`, in a drawn subtree. */
function keyed(nodes: readonly VNode[], keys: readonly string[]): VNode | undefined {
  const wanted = new Set(keys);
  return nodes.flatMap(walk).find((n) => n.tag === "g" && wanted.has(String(n.attrs["data-key"])));
}

/** Where a leader meets a node: the middle of its right edge (a column beside), or of its bottom edge (a band under). */
export type NodeEdge = "right" | "bottom";

const EDGE_POINT: Readonly<Record<NodeEdge, (box: Box) => Pt>> = {
  right: (box) => ({ x: box.x + box.w, y: box.y + box.h / 2 }),
  bottom: (box) => ({ x: box.x + box.w / 2, y: box.y + box.h }),
};

/** O(nodes) Where the piece `piece` of a drawn structure sits: a node's edge facing the callouts, else an edge's middle. */
export function drawnPiece(
  nodes: readonly VNode[],
  piece: string,
  facing: NodeEdge = "right",
): DrawnPiece | undefined {
  const node = keyed(nodes, nodeKeys(piece));
  const box = node && bodyBox(node);
  if (node && box) return { anchor: EDGE_POINT[facing](box), dim: isDim(node) };
  const edge = keyed(nodes, edgeKeys(piece));
  const middle = edge && edgeMiddle(edge);
  return edge && middle ? { anchor: middle, dim: isDim(edge) } : undefined;
}

/** O(nodes) The bodies of a drawn structure's nodes (`node:` and `part:` groups), which leaders go around. */
export function bodyBoxes(nodes: readonly VNode[]): Box[] {
  return nodes
    .flatMap(walk)
    .filter((n) => n.tag === "g" && /^(node|part):/.test(String(n.attrs["data-key"] ?? "")))
    .flatMap((n) => bodyBox(n) ?? []);
}
