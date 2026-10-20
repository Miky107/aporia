// One automaton, one pass: injection + safety + hedge tags share a single scan of the normalized text.
import { compileLexicon, scoreByTag, type TagScore } from "../match/lexicon.js";
import { normalizeForMatch } from "../match/normalize.js";
import { INJECTION_LEXICON, INJECTION_TAGS } from "./injection.js";
import { SAFETY_LEXICON } from "./safety.js";
import { HEDGE_LEXICON } from "./style.js";

export interface LexicalScan {
  readonly normalized: string;
  readonly byTag: ReadonlyMap<string, TagScore>;
}

export interface LexicalScanner {
  scan(text: string): LexicalScan;
}

const DELIMITER = "injection.delimiter";

export function createScanner(): LexicalScanner {
  const lexicon = compileLexicon([...INJECTION_LEXICON, ...SAFETY_LEXICON, ...HEDGE_LEXICON]);
  return {
    scan(text) {
      const { text: normalized, stats } = normalizeForMatch(text);
      const byTag = new Map(scoreByTag(lexicon, normalized));
      if (stats.angles >= 2) {
        const cur = byTag.get(DELIMITER) ?? { hits: 0, score: 0 };
        byTag.set(DELIMITER, { hits: cur.hits + 1, score: cur.score + 1 });
      }
      return { normalized, byTag };
    },
  };
}

export const tagHits = (scan: LexicalScan, tag: string): number => scan.byTag.get(tag)?.hits ?? 0;

export function injectionTotals(scan: LexicalScan): TagScore {
  let hits = 0;
  let score = 0;
  for (const tag of INJECTION_TAGS) {
    const s = scan.byTag.get(tag);
    hits += s?.hits ?? 0;
    score += s?.score ?? 0;
  }
  return { hits, score };
}
