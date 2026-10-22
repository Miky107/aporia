import { layerGraph, type Edge } from "../shared/layered.js";
import type { GEdge, Graph } from "./graph.js";
import { DUMMY_SIZE, measureLabel, type Sized } from "./measure.js";

/** One edge as the run of nodes it passes: its endpoints, and one dummy per layer strictly between them. */
export interface Chain {
  readonly from: string;
  readonly to: string;
  /** Ids from the lower-numbered layer to the higher-numbered one. */
  readonly ids: readonly string[];
  /** The edge runs against `ids`, from the higher-numbered layer to the lower. */
  readonly reversed: boolean;
}

export interface Plan {
  readonly layers: readonly (readonly string[])[];
  /** Layer of every real node and every dummy. */
  readonly layerOf: ReadonlyMap<string, number>;
  /** Index-aligned with `graph.edges`. */
  readonly chains: readonly Chain[];
  readonly sizes: ReadonlyMap<string, Sized>;
}

interface Build {
  readonly layerOf: Map<string, number>;
  readonly layers: string[][];
  readonly sizes: Map<string, Sized>;
}

const dummyId = (index: number, layer: number): string => `\u0000${String(index)}:${String(layer)}`;

/** O(L) Adds one dummy per layer strictly between the endpoints of edge `index`, and returns the ids in layer order. */
function midsOf(index: number, low: number, high: number, build: Build): string[] {
  const mids: string[] = [];
  for (let l = low + 1; l < high; l += 1) {
    const id = dummyId(index, l);
    build.sizes.set(id, DUMMY_SIZE);
    build.layerOf.set(id, l);
    build.layers[l]?.push(id);
    mids.push(id);
  }
  return mids;
}

/** O(L) The chain of one edge; a self-loop has no dummies, a long edge one per crossed layer. */
function chainOf(edge: GEdge, index: number, build: Build): Chain {
  if (edge.from === edge.to)
    return { from: edge.from, to: edge.to, ids: [edge.from, edge.to], reversed: false };
  const lf = build.layerOf.get(edge.from) ?? 0;
  const lt = build.layerOf.get(edge.to) ?? 0;
  const reversed = lt < lf;
  const low = reversed ? edge.to : edge.from;
  const high = reversed ? edge.from : edge.to;
  const lowLayer = Math.min(lf, lt);
  const mids = midsOf(index, lowLayer, Math.max(lf, lt), build);
  return { from: edge.from, to: edge.to, ids: [low, ...mids, high], reversed };
}

/**
 * O(V+E) Layers with every isolated node (no edge to another node) one layer after the nearest connected node declared
 * before it, so it reads as the next step of the flow instead of piling into the first layer; none moves when no node
 * is connected.
 */
export function placeIsolated(
  ids: readonly string[],
  pairs: readonly Edge[],
  layerOf: ReadonlyMap<string, number>,
): Map<string, number> {
  const linked = new Set(pairs.filter(([a, b]) => a !== b).flat());
  const placed = new Map(layerOf);
  if (linked.size === 0) return placed;
  let last: number | undefined;
  for (const id of ids) {
    if (linked.has(id)) last = layerOf.get(id) ?? 0;
    else if (last !== undefined) placed.set(id, last + 1);
  }
  return placed;
}

/** O(V+E) Layers of the graph (longest path, empty layers dropped) with the chain of every edge; boxes at most `maxW` wide. */
export function planGraph(graph: Graph, maxW?: number): Plan {
  const ids = graph.nodes.map((n) => n.id);
  const pairs = graph.edges.map((e): Edge => [e.from, e.to]);
  const raw = placeIsolated(ids, pairs, layerGraph(ids, pairs).layerOf);
  const used = [...new Set(ids.map((id) => raw.get(id) ?? 0))].sort((a, b) => a - b);
  const rank = new Map(used.map((l, i) => [l, i] as const));
  const layerOf = new Map(ids.map((id) => [id, rank.get(raw.get(id) ?? 0) ?? 0] as const));
  const layers: string[][] = used.map(() => []);
  for (const id of ids) layers[layerOf.get(id) ?? 0]?.push(id);
  const sizes = new Map<string, Sized>(
    graph.nodes.map((n) => [n.id, measureLabel(n.label, maxW, n.sub)] as const),
  );
  const build: Build = { layerOf, layers, sizes };
  const chains = graph.edges.map((e, i) => chainOf(e, i, build));
  return { layers, layerOf, chains, sizes };
}
