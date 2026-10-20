// Direction leak (R-08 §3 a): a synonym of the expected direction is a leak unless the text presents the
// alternatives ("does it go up, down or stay the same?"), i.e. a different-direction synonym lies within WINDOW chars.
import { compileLexicon, type CompiledLexicon } from "../../match/lexicon.js";
import { resolveLang } from "../../lexicons/source.js";
import { DIRECTION_TAG_PREFIX, directionLexicon, type Direction } from "../../lexicons/style.js";
import type { LeakPart } from "./part.js";

/** Characters around a hit searched for a symmetric alternative. */
export const ALT_WINDOW = 24;

interface Hit {
  readonly dir: Direction;
  readonly end: number;
  cleared: boolean;
}

const compiled = new Map<string, CompiledLexicon>();

/** Compiled once per language ("*" = every language when the turn language is unknown). */
function lexicon(lang: string | undefined): CompiledLexicon {
  const key = lang === undefined ? "*" : resolveLang(lang);
  let lex = compiled.get(key);
  if (lex === undefined) {
    lex = compileLexicon(directionLexicon(lang));
    compiled.set(key, lex);
  }
  return lex;
}

const directionOf = (tag: string): Direction => tag.slice(DIRECTION_TAG_PREFIX.length) as Direction;

export function directionPart(expected: Direction, lang?: string): LeakPart {
  const lex = lexicon(lang);
  const cursor = lex.cursor();
  let hits: Hit[] = [];
  let pos = 0;

  const register = (dir: Direction, end: number): void => {
    const hit: Hit = { dir, end, cleared: false };
    for (const other of hits) {
      if (other.dir !== dir && end - other.end <= ALT_WINDOW) {
        other.cleared = true;
        hit.cleared = true;
      }
    }
    hits.push(hit);
  };

  const confirmed = (atEnd: boolean): boolean => {
    const leak = hits.some((h) => !h.cleared && h.dir === expected && (atEnd || pos - h.end >= ALT_WINDOW));
    hits = hits.filter((h) => pos - h.end < ALT_WINDOW);
    return leak;
  };

  const feedNorm = (norm: string): void => {
    cursor.feed(norm, (i, end) => {
      register(directionOf(lex.tags[i] ?? ""), end);
    });
    pos += norm.length;
  };

  return {
    feed: (norm) => {
      feedNorm(norm);
      return confirmed(false) ? "direction" : undefined;
    },
    end: (needsFrameSpace) => {
      if (needsFrameSpace) feedNorm(" ");
      return confirmed(true) ? "direction" : undefined;
    },
  };
}
