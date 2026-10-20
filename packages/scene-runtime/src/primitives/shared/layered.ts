export type Edge = readonly [string, string];

export interface Layering {
  /** Node ids per layer, in input order. */
  readonly layers: readonly (readonly string[])[];
  readonly layerOf: ReadonlyMap<string, number>;
  /** Edges ignored while ordering because they closed a cycle. */
  readonly broken: number;
}

interface State {
  readonly layerOf: Map<string, number>;
  readonly pending: Map<string, number>;
  readonly done: Set<string>;
  readonly out: ReadonlyMap<string, readonly string[]>;
  broken: number;
}

function adjacency(ids: readonly string[], edges: readonly Edge[]): { out: Map<string, string[]>; indegree: Map<string, number> } {
  const known = new Set(ids);
  const seen = new Set<string>();
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  const indegree = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const [a, b] of edges) {
    const key = `${a}\u0000${b}`;
    if (a === b || !known.has(a) || !known.has(b) || seen.has(key)) continue;
    seen.add(key);
    out.get(a)?.push(b);
    indegree.set(b, (indegree.get(b) ?? 0) + 1);
  }
  return { out, indegree };
}

function release(state: State, id: string, queue: string[]): void {
  state.done.add(id);
  const layer = state.layerOf.get(id) ?? 0;
  for (const next of state.out.get(id) ?? []) {
    if (state.done.has(next)) {
      state.broken += 1;
      continue;
    }
    state.layerOf.set(next, Math.max(state.layerOf.get(next) ?? 0, layer + 1));
    const left = (state.pending.get(next) ?? 0) - 1;
    state.pending.set(next, left);
    if (left === 0) queue.push(next);
  }
}

function drain(state: State, queue: string[]): void {
  for (let head = 0; head < queue.length; head += 1) release(state, queue[head] ?? "", queue);
}

/** O(V+E) Longest-path layering by Kahn's algorithm; a cycle is broken at the first unplaced node in input order. */
export function layerGraph(ids: readonly string[], edges: readonly Edge[]): Layering {
  const { out, indegree } = adjacency(ids, edges);
  const state: State = { layerOf: new Map(ids.map((id) => [id, 0])), pending: indegree, done: new Set(), out, broken: 0 };
  let cursor = 0;
  const queue = ids.filter((id) => indegree.get(id) === 0);
  drain(state, queue);
  while (state.done.size < ids.length) {
    while (state.done.has(ids[cursor] ?? "")) cursor += 1;
    const forced = ids[cursor] ?? "";
    const forcedQueue = [forced];
    drain(state, forcedQueue);
  }
  return { layers: collect(ids, state.layerOf), layerOf: state.layerOf, broken: state.broken };
}

function collect(ids: readonly string[], layerOf: ReadonlyMap<string, number>): string[][] {
  const depth = Math.max(0, ...ids.map((id) => layerOf.get(id) ?? 0)) + 1;
  const layers: string[][] = Array.from({ length: ids.length === 0 ? 0 : depth }, () => []);
  for (const id of ids) layers[layerOf.get(id) ?? 0]?.push(id);
  return layers;
}
