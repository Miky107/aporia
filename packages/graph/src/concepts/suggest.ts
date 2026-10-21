// Embedding-based candidate search (ADR-036 decision 4). Embeddings suggest; they never confirm or create nodes alone (ADR-007 section 4).
export interface ConceptVector {
  readonly conceptId: string;
  // Threads where the concept is mentioned. A candidate counts only with a mention in a thread other than the query's.
  readonly threadIds: readonly string[];
  readonly vector: readonly number[];
}

export interface SuggestQuery {
  readonly conceptId: string;
  readonly threadId: string;
  readonly vector: readonly number[];
}

export interface SuggestOptions {
  readonly threshold: number;
  readonly k: number;
  // Concept ids that must not be suggested again: rejected pairs and pairs already linked.
  readonly excluded: ReadonlySet<string>;
}

export interface Suggestion {
  readonly conceptId: string;
  readonly score: number;
}

export function cosine(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length)
    throw new RangeError(
      `embedding dimension mismatch: ${String(a.length)} vs ${String(b.length)}`,
    );
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function eligible(
  query: SuggestQuery,
  candidate: ConceptVector,
  excluded: ReadonlySet<string>,
): boolean {
  if (candidate.conceptId === query.conceptId || excluded.has(candidate.conceptId)) return false;
  return candidate.threadIds.some((threadId) => threadId !== query.threadId);
}

function byScoreThenId(a: Suggestion, b: Suggestion): number {
  return b.score - a.score || (a.conceptId < b.conceptId ? -1 : a.conceptId > b.conceptId ? 1 : 0);
}

// Top-k candidates at or above the threshold, best first. Deterministic: ties are broken by concept id.
export function suggestLinks(
  query: SuggestQuery,
  pool: readonly ConceptVector[],
  options: SuggestOptions,
): Suggestion[] {
  if (!Number.isInteger(options.k) || options.k < 0)
    throw new RangeError("k must be a non-negative integer");
  if (options.threshold < 0 || options.threshold > 1)
    throw new RangeError("threshold must be within [0, 1]");
  return pool
    .filter((candidate) => eligible(query, candidate, options.excluded))
    .map((candidate) => ({
      conceptId: candidate.conceptId,
      score: cosine(query.vector, candidate.vector),
    }))
    .filter((suggestion) => suggestion.score >= options.threshold)
    .sort(byScoreThenId)
    .slice(0, options.k);
}
