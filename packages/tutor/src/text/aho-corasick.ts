/** Multi-pattern whole-word matcher (Aho-Corasick): one pass over the text, independent of lexicon size. */
export interface Matcher {
  /** First lexicon phrase found as a whole word/phrase, or undefined. */
  first(text: string): string | undefined;
}

interface Node {
  readonly next: Map<string, number>;
  fail: number;
  readonly out: string[];
}

const WORD = /[\p{L}\p{N}]/u;
const fold = (s: string): string => s.normalize("NFC").toLowerCase();

function buildTrie(patterns: readonly string[]): Node[] {
  const nodes: Node[] = [{ next: new Map(), fail: 0, out: [] }];
  for (const raw of patterns) {
    const pattern = fold(raw);
    let at = 0;
    for (const ch of pattern) {
      let to = nodes[at]?.next.get(ch);
      if (to === undefined) {
        to = nodes.length;
        nodes.push({ next: new Map(), fail: 0, out: [] });
        nodes[at]?.next.set(ch, to);
      }
      at = to;
    }
    nodes[at]?.out.push(pattern);
  }
  return nodes;
}

/** Follows failure links from `from` until a state with a `ch` transition (or the root) is reached. */
function fallback(nodes: readonly Node[], from: number, ch: string): number {
  let at = from;
  while (at !== 0 && !nodes[at]?.next.has(ch)) at = nodes[at]?.fail ?? 0;
  return at;
}

function linkChild(nodes: Node[], parent: Node, ch: string, to: number): void {
  const child = nodes[to];
  if (!child) return;
  const target = nodes[fallback(nodes, parent.fail, ch)]?.next.get(ch);
  child.fail = target !== undefined && target !== to ? target : 0;
  child.out.push(...(nodes[child.fail]?.out ?? []));
}

function link(nodes: Node[]): void {
  const queue: number[] = [...(nodes[0]?.next.values() ?? [])];
  for (let head = 0; head < queue.length; head += 1) {
    const node = nodes[queue[head] ?? 0];
    for (const [ch, to] of node?.next ?? []) {
      if (node) linkChild(nodes, node, ch, to);
      queue.push(to);
    }
  }
}

const isWholeWord = (text: string, start: number, end: number): boolean =>
  !WORD.test(text.charAt(start - 1)) && !WORD.test(text.charAt(end));

export function createMatcher(patterns: readonly string[]): Matcher {
  const nodes = buildTrie(patterns);
  link(nodes);
  return {
    first(raw) {
      const text = fold(raw);
      let at = 0;
      for (let i = 0; i < text.length; i += 1) {
        const ch = text.charAt(i);
        at = nodes[fallback(nodes, at, ch)]?.next.get(ch) ?? 0;
        const hit = nodes[at]?.out.find((p) => isWholeWord(text, i + 1 - p.length, i + 1));
        if (hit !== undefined) return hit;
      }
      return undefined;
    },
  };
}
