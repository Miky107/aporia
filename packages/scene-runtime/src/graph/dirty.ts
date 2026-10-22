import type { Graph } from "./compile.js";

/** What changed since the last paint. */
export interface Change {
  readonly params: Iterable<string>;
  /** Revealed stages changed (gated nodes become dirty). */
  readonly revealed?: boolean;
  /** Derived values were hidden or shown: the text of every node may change. */
  readonly remasked?: boolean;
}

function seedsOf(graph: Graph, change: Change): number[] {
  const names = [...change.params];
  const direct = names.flatMap((name) => graph.paramIndex.get(name) ?? []);
  const model = names.some((name) => graph.modelParams.has(name)) ? graph.modelNodes : [];
  const gated = change.revealed === true ? graph.gatedNodes : [];
  return [...direct, ...model, ...gated, ...(change.remasked === true ? graph.order : [])];
}

/**
 * Nodes to repaint: the seeds (nodes that mention a changed param, the model's readers if a model param changed, gated
 * nodes if stages changed, every node if derived values were hidden or shown) plus everything that transitively reads them, in painting order.
 * O(seeds + edges visited) for the closure, then O(k log k) to order the k dirty nodes by their precomputed rank.
 */
export function dirtyNodes(graph: Graph, change: Change): number[] {
  const seen = new Uint8Array(graph.nodes.length);
  const queue: number[] = [];
  const visit = (index: number): void => {
    if (seen[index] === 1) return;
    seen[index] = 1;
    queue.push(index);
  };
  seedsOf(graph, change).forEach(visit);
  for (let head = 0; head < queue.length; head += 1)
    (graph.dependents[queue[head] ?? 0] ?? []).forEach(visit);
  return queue.toSorted((a, b) => (graph.rank[a] ?? 0) - (graph.rank[b] ?? 0));
}
