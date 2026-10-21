import { asBoolean, asString, isRecord, oneOf, RenderError, type Props } from "../../props/read.js";
import type { Tone } from "../shared/tones.js";

export const TONE_NAMES: readonly Tone[] = ["ink", "accent", "tension", "muted"];
export const MAX_NODES = 40;

/** A node as drawn; `ring` draws the double outline of an accepting state. */
export interface NodeInput {
  readonly id: string;
  readonly label: string;
  readonly tone: Tone;
  readonly ring: boolean;
}

export interface EdgeInput {
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly directed: boolean;
}

/** One edge per ordered pair: parallel edges merged, their labels joined. */
export interface GEdge {
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly directed: boolean;
}

export interface Graph {
  readonly nodes: readonly NodeInput[];
  readonly edges: readonly GEdge[];
  /** Selected (or current) node id; checked when drawn, not when parsed, so the table rung still works. */
  readonly selected: string | undefined;
}

interface Merged {
  readonly from: string;
  readonly to: string;
  readonly labels: string[];
  directed: boolean;
}

/** O(E) One edge per ordered pair, in first-seen order; labels deduplicated and joined by ", ". */
function mergeEdges(edges: readonly EdgeInput[]): GEdge[] {
  const merged = new Map<string, Merged>();
  for (const e of edges) {
    const key = JSON.stringify([e.from, e.to]);
    const entry = merged.get(key) ?? { from: e.from, to: e.to, labels: [], directed: false };
    if (e.label !== "" && !entry.labels.includes(e.label)) entry.labels.push(e.label);
    entry.directed = entry.directed || e.directed;
    merged.set(key, entry);
  }
  return [...merged.values()].map((e) => ({
    from: e.from,
    to: e.to,
    label: e.labels.join(", "),
    directed: e.directed,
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

const nodeInput = (raw: Props): NodeInput => {
  const id = asString(raw["id"], "");
  return {
    id,
    label: asString(raw["label"], id),
    tone: oneOf<Tone>(raw["tone"], TONE_NAMES, "ink"),
    ring: false,
  };
};

const edgeInput = (raw: Props): EdgeInput => ({
  from: asString(raw["from"], ""),
  to: asString(raw["to"], ""),
  label: asString(raw["label"], ""),
  directed: asBoolean(raw["directed"], true),
});

/** O(V+E) The graph of `nodes`/`edges`/`selected` props; throws RenderError for malformed or dangling entries. */
export function parseGraph(props: Props): Graph {
  const nodes = recordList(props["nodes"], "nodes").map(nodeInput);
  const edges = recordList(props["edges"], "edges").map(edgeInput);
  const picked = asString(props["selected"], "");
  return makeGraph(nodes, edges, picked === "" ? undefined : picked);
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
