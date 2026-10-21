import { SEARCH_RRF_K } from "./limits.js";

export interface FusedHit {
  readonly id: string;
  readonly score: number;
}

/**
 * Reciprocal rank fusion (Cormack et al. 2009) over ranked id lists, best first. Rank starts at 1 in every list. An id
 * repeated inside one list counts at its first position only. Hits sort by score descending, then by id ascending.
 */
export function fuseRanked(
  lists: readonly (readonly string[])[],
  k: number = SEARCH_RRF_K,
): FusedHit[] {
  const ranksById = new Map<string, number[]>();
  for (const list of lists) {
    const seen = new Set<string>();
    for (const [position, id] of list.entries()) {
      if (!seen.has(id)) {
        seen.add(id);
        const ranks = ranksById.get(id) ?? [];
        ranks.push(position + 1);
        ranksById.set(id, ranks);
      }
    }
  }
  const hits = [...ranksById].map(([id, ranks]) => ({ id, score: scoreOf(ranks, k) }));
  hits.sort((a, b) => (b.score === a.score ? compareIds(a.id, b.id) : b.score - a.score));
  return hits;
}

// Summed in ascending rank order, so ids with the same rank multiset get bit-identical scores whatever the list order.
function scoreOf(ranks: readonly number[], k: number): number {
  return [...ranks].sort((a, b) => a - b).reduce((sum, rank) => sum + 1 / (k + rank), 0);
}

function compareIds(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}
