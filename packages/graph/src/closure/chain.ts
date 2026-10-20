import { type ClosureEntry, EXCERPT_CLOSURE_DEPTH } from "./types.js";

function byDepthThenId(a: ClosureEntry, b: ClosureEntry): number {
  return a.depth - b.depth || (a.knId < b.knId ? -1 : a.knId > b.knId ? 1 : 0);
}

// Keeps the nearest depth of each ancestor, so diamond-shaped prerequisites appear once.
function nearestPerAncestor(entries: readonly ClosureEntry[]): ClosureEntry[] {
  const nearest = new Map<string, ClosureEntry>();
  for (const entry of entries) {
    const known = nearest.get(entry.knId);
    if (known === undefined || entry.depth < known.depth) {
      nearest.set(entry.knId, entry);
    }
  }
  return [...nearest.values()];
}

// Requirement chain, nearest first: depth-bounded, deduplicated, deterministic. O(a log a) with a = |entries|.
export function boundedChain(entries: readonly ClosureEntry[], limit: number, maxDepth: number = EXCERPT_CLOSURE_DEPTH): ClosureEntry[] {
  const within = entries.filter((entry) => entry.depth >= 1 && entry.depth <= maxDepth);
  return nearestPerAncestor(within).sort(byDepthThenId).slice(0, Math.max(0, limit));
}

export function chainIds(entries: readonly ClosureEntry[], limit: number, maxDepth: number = EXCERPT_CLOSURE_DEPTH): string[] {
  return boundedChain(entries, limit, maxDepth).map((entry) => entry.knId);
}

// Direct prerequisites are the depth-1 rows of the closure: no separate edge walk is needed.
export function directPrereqs(entries: readonly ClosureEntry[]): string[] {
  return entries.filter((entry) => entry.depth === 1).map((entry) => entry.knId);
}
