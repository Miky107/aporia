// Incremental answer-leak detector (OUT-09). Shared by the whole-text guard and the stream guard.
import type { GuardrailsConfig } from "../../config/schema.js";
import { compileLexicon } from "../../match/lexicon.js";
import { createNormalizer } from "../../match/normalize.js";
import type { ExpectedAnswer } from "../../types.js";
import { directionPart } from "./direction.js";
import { numericPart } from "./numeric.js";
import type { LeakCode, LeakPart } from "./part.js";

export interface LeakDetector {
  feed(chunk: string): LeakCode | undefined;
  end(): LeakCode | undefined;
}

function shapePart(shape: string): LeakPart | undefined {
  const lex = compileLexicon([{ phrase: shape, tag: "shape" }]);
  if (lex.size === 0) return undefined;
  const cursor = lex.cursor();
  let found = false;
  const scan = (norm: string): LeakCode | undefined => {
    cursor.feed(norm, () => void (found = true));
    return found ? "shape" : undefined;
  };
  return { feed: (norm) => scan(norm), end: (frame) => scan(frame ? " " : "") };
}

function partsFor(expected: ExpectedAnswer, cfg: GuardrailsConfig, lang: string | undefined): LeakPart[] {
  const candidates: (LeakPart | undefined)[] = [
    expected.kind === "direction" ? directionPart(expected.value, lang) : undefined,
    expected.kind === "shape" ? shapePart(expected.value) : undefined,
    numericPart(expected, cfg.answerLeak.relTolerance),
  ];
  return candidates.filter((p): p is LeakPart => p !== undefined);
}

export function createLeakDetector(expected: ExpectedAnswer, cfg: GuardrailsConfig, lang?: string): LeakDetector {
  const parts = partsFor(expected, cfg, lang);
  const normalizer = createNormalizer();
  let endsWithSeparator = true;
  const firstCode = (visit: (p: LeakPart) => LeakCode | undefined): LeakCode | undefined => {
    for (const p of parts) {
      const code = visit(p);
      if (code !== undefined) return code;
    }
    return undefined;
  };
  return {
    feed(chunk) {
      const norm = normalizer.push(chunk);
      if (norm.length > 0) endsWithSeparator = norm.endsWith(" ");
      return firstCode((p) => p.feed(norm, chunk));
    },
    end: () => firstCode((p) => p.end(!endsWithSeparator)),
  };
}

/** Convenience for whole texts. */
export function findLeak(text: string, expected: ExpectedAnswer, cfg: GuardrailsConfig, lang?: string): LeakCode | undefined {
  const d = createLeakDetector(expected, cfg, lang);
  return d.feed(text) ?? d.end();
}
