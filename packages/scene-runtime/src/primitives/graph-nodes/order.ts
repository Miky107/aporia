import type { Chain, Plan } from "./plan.js";

const SWEEPS = 4;

type Adjacency = ReadonlyMap<string, readonly string[]>;

/** O(E) Neighbours of each node in the layer above (`up`) and the layer below (`down`), from the consecutive steps of every chain. */
export function adjacencyOf(
  chains: readonly Chain[],
  layerOf: ReadonlyMap<string, number>,
): { readonly up: Adjacency; readonly down: Adjacency } {
  const up = new Map<string, string[]>();
  const down = new Map<string, string[]>();
  const add = (m: Map<string, string[]>, key: string, value: string): void => {
    const list = m.get(key);
    if (list) list.push(value);
    else m.set(key, [value]);
  };
  for (const chain of chains) {
    for (let i = 0; i + 1 < chain.ids.length; i += 1) {
      const a = chain.ids[i] ?? "";
      const b = chain.ids[i + 1] ?? "";
      if ((layerOf.get(b) ?? 0) === (layerOf.get(a) ?? 0) + 1) {
        add(down, a, b);
        add(up, b, a);
      }
    }
  }
  return { up, down };
}

function meanPos(
  ns: readonly string[] | undefined,
  pos: ReadonlyMap<string, number>,
  fallback: number,
): number {
  if (ns === undefined || ns.length === 0) return fallback;
  return ns.reduce((total, n) => total + (pos.get(n) ?? 0), 0) / ns.length;
}

/** O(R log R) A layer's ids sorted by the mean position of their neighbours; ties keep their place. */
function sortRow(
  row: readonly string[],
  adj: Adjacency,
  pos: ReadonlyMap<string, number>,
): string[] {
  const score = new Map(row.map((id, i) => [id, meanPos(adj.get(id), pos, i)] as const));
  return [...row].sort(
    (a, b) => (score.get(a) ?? 0) - (score.get(b) ?? 0) || (pos.get(a) ?? 0) - (pos.get(b) ?? 0),
  );
}

/** O(V log V) Reorders layer `l` against its fixed neighbouring layer, then refreshes the positions. */
function sweep(layers: string[][], l: number, adj: Adjacency, pos: Map<string, number>): void {
  const row = layers[l];
  if (row === undefined) return;
  const next = sortRow(row, adj, pos);
  layers[l] = next;
  next.forEach((id, i) => pos.set(id, i));
}

/** O(S * (V+E) log V) Barycentre sweeps down and up the layers; the layers keep their numbers. */
export function orderLayers(plan: Plan): string[][] {
  const { up, down } = adjacencyOf(plan.chains, plan.layerOf);
  const layers = plan.layers.map((row) => [...row]);
  const pos = new Map<string, number>();
  for (const row of layers) row.forEach((id, i) => pos.set(id, i));
  for (let s = 0; s < SWEEPS; s += 1) {
    for (let l = 1; l < layers.length; l += 1) sweep(layers, l, up, pos);
    for (let l = layers.length - 2; l >= 0; l -= 1) sweep(layers, l, down, pos);
  }
  return layers;
}
