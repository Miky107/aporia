// Single-pass Aho-Corasick multi-pattern matcher. Build O(sum |p|); scan O(n + hits); cursor state is one integer.
export type HitHandler = (patternIndex: number, end: number) => void;

export interface MatchCursor {
  /** Feeds a chunk; `end` offsets are absolute (exclusive) across all chunks fed so far. */
  feed(chunk: string, onHit: HitHandler): void;
}

interface Automaton {
  readonly edges: readonly ReadonlyMap<number, number>[];
  readonly fail: Int32Array;
  readonly dict: Int32Array;
  readonly out: Int32Array;
}

function buildTrie(patterns: readonly string[]): { edges: Map<number, number>[]; out: number[] } {
  const edges: Map<number, number>[] = [new Map<number, number>()];
  const out: number[] = [-1];
  patterns.forEach((pattern, index) => {
    if (pattern.length === 0) return;
    let node = 0;
    for (let i = 0; i < pattern.length; i++) {
      const c = pattern.charCodeAt(i);
      let next = edges[node]?.get(c);
      if (next === undefined) {
        next = edges.length;
        edges[node]?.set(c, next);
        edges.push(new Map());
        out.push(-1);
      }
      node = next;
    }
    if (out[node] === -1) out[node] = index;
  });
  return { edges, out };
}

function failureOf(edges: readonly ReadonlyMap<number, number>[], fail: Int32Array, parent: number, c: number): number {
  let f = fail[parent] ?? 0;
  while (f !== 0 && !edges[f]?.has(c)) f = fail[f] ?? 0;
  const candidate = parent === 0 ? 0 : (edges[f]?.get(c) ?? 0);
  return candidate;
}

/** Nearest proper suffix state that ends a pattern (dictionary link). */
const dictLink = (out: Int32Array, dict: Int32Array, f: number): number => ((out[f] ?? -1) >= 0 ? f : (dict[f] ?? -1));

function link(trie: { edges: Map<number, number>[]; out: number[] }): Automaton {
  const size = trie.edges.length;
  const fail = new Int32Array(size);
  const dict = new Int32Array(size).fill(-1);
  const out = Int32Array.from(trie.out);
  const queue: number[] = [...(trie.edges[0]?.values() ?? [])];
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head] ?? 0;
    for (const [c, child] of trie.edges[node] ?? []) {
      fail[child] = failureOf(trie.edges, fail, node, c);
      queue.push(child);
    }
    dict[node] = dictLink(out, dict, fail[node] ?? 0);
  }
  return { edges: trie.edges, fail, dict, out };
}

export class AhoCorasick {
  private readonly automaton: Automaton;

  /** Patterns must already be normalized; empty patterns are ignored. Duplicate patterns report only the first index. */
  constructor(patterns: readonly string[]) {
    this.automaton = link(buildTrie(patterns));
  }

  private step(state: number, c: number): number {
    const { edges, fail } = this.automaton;
    let s = state;
    while (s !== 0 && !edges[s]?.has(c)) s = fail[s] ?? 0;
    return edges[s]?.get(c) ?? 0;
  }

  private report(state: number, end: number, onHit: HitHandler): void {
    const { out, dict } = this.automaton;
    let node = (out[state] ?? -1) >= 0 ? state : (dict[state] ?? -1);
    while (node > 0) {
      onHit(out[node] ?? -1, end);
      node = dict[node] ?? -1;
    }
  }

  scan(text: string, onHit: HitHandler): void {
    this.cursor().feed(text, onHit);
  }

  cursor(): MatchCursor {
    let state = 0;
    let offset = 0;
    return {
      feed: (chunk, onHit) => {
        for (let i = 0; i < chunk.length; i++) {
          state = this.step(state, chunk.charCodeAt(i));
          this.report(state, offset + i + 1, onHit);
        }
        offset += chunk.length;
      },
    };
  }
}
