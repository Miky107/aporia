// Tagged, weighted lexicons compiled into one automaton (R-08 §9: one pass feeds injection, safety and hedges).
import { AhoCorasick, type HitHandler, type MatchCursor } from "./aho-corasick.js";
import { normalizeForMatch } from "./normalize.js";

export interface LexiconEntry {
  readonly phrase: string;
  readonly tag: string;
  readonly weight?: number;
}

export interface CompiledLexicon {
  readonly matcher: AhoCorasick;
  readonly tags: readonly string[];
  readonly weights: readonly number[];
  readonly size: number;
  /** Cursor over the framed normalized stream: the leading frame space is already consumed. */
  cursor(): MatchCursor;
  scanNormalized(framed: string, onHit: (tag: string, weight: number) => void): void;
}

/** Every phrase is normalized and framed with spaces, so matches always respect word boundaries. */
export function compileLexicon(entries: readonly LexiconEntry[]): CompiledLexicon {
  const seen = new Set<string>();
  const kept: LexiconEntry[] = [];
  const patterns: string[] = [];
  for (const e of entries) {
    const framed = normalizeForMatch(e.phrase).text;
    const key = `${e.tag}\u0000${framed}`;
    if (framed.trim().length === 0 || seen.has(key)) continue;
    seen.add(key);
    kept.push(e);
    patterns.push(framed);
  }
  const matcher = new AhoCorasick(patterns);
  const tags = kept.map((e) => e.tag);
  const weights = kept.map((e) => e.weight ?? 1);
  const toHandler = (onHit: (tag: string, weight: number) => void): HitHandler => (i) => {
    onHit(tags[i] ?? "", weights[i] ?? 1);
  };
  return {
    matcher,
    tags,
    weights,
    size: kept.length,
    cursor() {
      const c = matcher.cursor();
      c.feed(" ", () => undefined);
      return {
        feed: (chunk, onHit) => {
          c.feed(chunk, (i, end) => {
            onHit(i, end - 1);
          });
        },
      };
    },
    scanNormalized: (framed, onHit) => {
      matcher.scan(framed, toHandler(onHit));
    },
  };
}

export interface TagScore {
  readonly hits: number;
  readonly score: number;
}

/** Aggregates hits per tag in one pass. */
export function scoreByTag(lex: CompiledLexicon, framed: string): ReadonlyMap<string, TagScore> {
  const acc = new Map<string, { hits: number; score: number }>();
  lex.scanNormalized(framed, (tag, weight) => {
    const cur = acc.get(tag) ?? { hits: 0, score: 0 };
    cur.hits += 1;
    cur.score += weight;
    acc.set(tag, cur);
  });
  return acc;
}
