import type { PrerequisiteEdge } from "./types.js";

// Kahn-style placement: a node is placed once everything it requires is placed. Among ready nodes the smallest rank wins.
// Nodes left unplaced are blocked by a requirement cycle (or depend on one).
export interface Placement {
  readonly order: readonly string[];
  readonly blocked: readonly string[];
}

function rankOf(key: string, rank: ReadonlyMap<string, number>): number {
  return rank.get(key) ?? Number.MAX_SAFE_INTEGER;
}

function precedes(a: string, b: string, rank: ReadonlyMap<string, number>): boolean {
  const ra = rankOf(a, rank);
  const rb = rankOf(b, rank);
  return ra !== rb ? ra < rb : a < b;
}

export function placeNodes(
  nodes: readonly string[],
  edges: readonly PrerequisiteEdge[],
  rank: ReadonlyMap<string, number>,
): Placement {
  const requires = new Map<string, string[]>(nodes.map((node) => [node, []]));
  for (const edge of edges) requires.get(edge.from)?.push(edge.to);
  const order: string[] = [];
  const placed = new Set<string>();
  for (;;) {
    const ready = nodes.filter(
      (node) => !placed.has(node) && (requires.get(node) ?? []).every((dep) => placed.has(dep)),
    );
    if (ready.length === 0) break;
    const next = ready.reduce((best, key) => (precedes(key, best, rank) ? key : best));
    placed.add(next);
    order.push(next);
  }
  return { order, blocked: nodes.filter((node) => !placed.has(node)) };
}

function byConfidenceThenKeys(a: PrerequisiteEdge, b: PrerequisiteEdge): number {
  return (
    a.confidence - b.confidence ||
    (a.from + "|" + a.to < b.from + "|" + b.to
      ? -1
      : a.from + "|" + a.to > b.from + "|" + b.to
        ? 1
        : 0)
  );
}

// Walks unplaced nodes along their weakest unplaced requirement until a node repeats: the repeated suffix is a cycle.
function findCycle(
  blocked: readonly string[],
  edges: readonly PrerequisiteEdge[],
): PrerequisiteEdge[] {
  const inBlocked = new Set(blocked);
  const trail: string[] = [blocked[0] ?? ""];
  const visitedAt = new Map<string, number>([[trail[0] ?? "", 0]]);
  for (;;) {
    const current = trail[trail.length - 1] ?? "";
    const next = edges
      .filter((edge) => edge.from === current && inBlocked.has(edge.to))
      .sort(byConfidenceThenKeys)[0];
    if (next === undefined) return [];
    const at = visitedAt.get(next.to);
    if (at !== undefined) return edgesAlong(trail.slice(at), edges);
    visitedAt.set(next.to, trail.length);
    trail.push(next.to);
  }
}

function edgesAlong(
  cycle: readonly string[],
  edges: readonly PrerequisiteEdge[],
): PrerequisiteEdge[] {
  const found: PrerequisiteEdge[] = [];
  cycle.forEach((from, i) => {
    const to = cycle[(i + 1) % cycle.length] ?? from;
    const edge = edges.find((candidate) => candidate.from === from && candidate.to === to);
    if (edge !== undefined) found.push(edge);
  });
  return found;
}

// Breaks each requirement cycle by dropping its least confident edge, one edge per round, until the graph is acyclic.
// Every blocked node requires some other blocked node, so a cycle always exists; the guard keeps a broken invariant from looping.
export function repairCycles(
  nodes: readonly string[],
  edges: readonly PrerequisiteEdge[],
  rank: ReadonlyMap<string, number>,
): { readonly edges: PrerequisiteEdge[]; readonly dropped: PrerequisiteEdge[] } {
  let current = [...edges];
  const dropped: PrerequisiteEdge[] = [];
  for (;;) {
    const { blocked } = placeNodes(nodes, current, rank);
    if (blocked.length === 0) return { edges: current, dropped };
    const cycle = findCycle(blocked, current).sort(byConfidenceThenKeys);
    const drop = cycle[0];
    if (drop === undefined) throw new Error("curriculum invariant: blocked nodes without a cycle");
    dropped.push(drop);
    current = current.filter((edge) => edge !== drop);
  }
}
