import {
  asBoolean,
  asString,
  isFiniteNumber,
  isRecord,
  oneOf,
  RenderError,
  type Props,
} from "../../props/read.js";
import type { Tone } from "../shared/tones.js";

export const TONE_NAMES: readonly Tone[] = ["ink", "accent", "tension", "muted"];
export const MAX_NODES = 40;

/** A node as drawn; `ring` draws the double outline of an accepting state. */
export interface NodeInput {
  readonly id: string;
  readonly label: string;
  readonly tone: Tone;
  readonly ring: boolean;
  /** Stage of a process at which the node becomes current; compared with the graph's `step`. */
  readonly stage?: number | undefined;
}

export interface EdgeInput {
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly directed: boolean;
  readonly stage?: number | undefined;
}

/** One edge per ordered pair: parallel edges merged, their labels joined. */
export interface GEdge {
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly directed: boolean;
  /** Earliest stage among the merged edges. */
  readonly stage?: number | undefined;
}

export interface Graph {
  readonly nodes: readonly NodeInput[];
  readonly edges: readonly GEdge[];
  /** Selected (or current) node id; checked when drawn, not when parsed, so the table rung still works. */
  readonly selected: string | undefined;
  /** Current stage of a step-through: nodes and edges with a later stage are dimmed, the current ones accented. */
  readonly step?: number | undefined;
}

interface Merged {
  readonly from: string;
  readonly to: string;
  readonly labels: string[];
  directed: boolean;
  stage: number | undefined;
}

/** O(E) One edge per ordered pair, in first-seen order; labels deduplicated and joined by ", ". */
function mergeEdges(edges: readonly EdgeInput[]): GEdge[] {
  const merged = new Map<string, Merged>();
  for (const e of edges) {
    const key = JSON.stringify([e.from, e.to]);
    const entry = merged.get(key) ?? {
      from: e.from,
      to: e.to,
      labels: [],
      directed: false,
      stage: undefined,
    };
    if (e.label !== "" && !entry.labels.includes(e.label)) entry.labels.push(e.label);
    entry.directed = entry.directed || e.directed;
    entry.stage = e.stage === undefined ? entry.stage : Math.min(e.stage, entry.stage ?? e.stage);
    merged.set(key, entry);
  }
  return [...merged.values()].map((e) => ({
    from: e.from,
    to: e.to,
    label: e.labels.join(", "),
    directed: e.directed,
    stage: e.stage,
  }));
}

/** O(V+E) A validated graph: unique non-empty node ids, edges between known nodes, parallel edges merged. */
export function makeGraph(
  nodes: readonly NodeInput[],
  edges: readonly EdgeInput[],
  selected: string | undefined,
): Graph {
  const ids = new Set<string>();
  for (const n of nodes) {
    if (n.id === "") throw new RenderError("node ids must not be empty");
    if (ids.has(n.id)) throw new RenderError(`duplicate node id ${n.id}`);
    ids.add(n.id);
  }
  for (const e of edges) {
    if (!ids.has(e.from) || !ids.has(e.to))
      throw new RenderError(`edge ${e.from} -> ${e.to} names an unknown node`);
  }
  return { nodes, edges: mergeEdges(edges), selected };
}

/** O(n) An array prop whose entries must all be objects; absent means empty. */
export function recordList(value: unknown, what: string): Props[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !(value as unknown[]).every(isRecord))
    throw new RenderError(`${what} must be a list of objects`);
  return value as Props[];
}

const stageOf = (raw: Props): number | undefined =>
  isFiniteNumber(raw["stage"]) ? raw["stage"] : undefined;

const nodeInput = (raw: Props): NodeInput => {
  const id = asString(raw["id"], "");
  return {
    id,
    label: asString(raw["label"], id),
    tone: oneOf<Tone>(raw["tone"], TONE_NAMES, "ink"),
    ring: false,
    stage: stageOf(raw),
  };
};

const edgeInput = (raw: Props): EdgeInput => ({
  from: asString(raw["from"], ""),
  to: asString(raw["to"], ""),
  label: asString(raw["label"], ""),
  directed: asBoolean(raw["directed"], true),
  stage: stageOf(raw),
});

/**
 * O(V+E) A step-through with no stage on any node or edge walks the nodes in the order given: node k is stage k and an
 * edge comes in with the later of its ends, so moving the step always moves the highlight.
 */
function staged(
  nodes: NodeInput[],
  edges: EdgeInput[],
): { nodes: NodeInput[]; edges: EdgeInput[] } {
  if (nodes.some((n) => n.stage !== undefined) || edges.some((e) => e.stage !== undefined))
    return { nodes, edges };
  const order = new Map(nodes.map((n, k) => [n.id, k] as const));
  return {
    nodes: nodes.map((n, k) => ({ ...n, stage: k })),
    edges: edges.map((e) => ({
      ...e,
      stage: Math.max(order.get(e.from) ?? 0, order.get(e.to) ?? 0),
    })),
  };
}

/** O(V+E) The graph of `nodes`/`edges`/`selected` props; throws RenderError for malformed or dangling entries. */
export function parseGraph(props: Props): Graph {
  const step = isFiniteNumber(props["step"]) ? props["step"] : undefined;
  const raw = {
    nodes: recordList(props["nodes"], "nodes").map(nodeInput),
    edges: recordList(props["edges"], "edges").map(edgeInput),
  };
  const { nodes, edges } = step === undefined ? raw : staged(raw.nodes, raw.edges);
  const picked = asString(props["selected"], "");
  const graph = makeGraph(nodes, edges, picked === "" ? undefined : picked);
  return step === undefined ? graph : { ...graph, step };
}

/** O(E) Distinct nodes joined to `id` by an edge in either direction, `id` itself excluded. */
export function neighborsOf(graph: Graph, id: string): Set<string> {
  const found = new Set<string>();
  for (const e of graph.edges) {
    if (e.from === id && e.to !== id) found.add(e.to);
    if (e.to === id && e.from !== id) found.add(e.from);
  }
  return found;
}
