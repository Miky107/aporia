// OUT-10.stream: verdict language blocked before it reaches the student (repair downstream).
import { verdictLexicon } from "../lexicons/style.js";
import { compileVerdictLexicon } from "../output/tone.js";
import { createNormalizer } from "../match/normalize.js";
import { block, pass } from "../results.js";
import { sample } from "../metrics.js";
import type { StreamGuard, StreamGuardState } from "../types.js";

const MIN_HOLD = 16;

export const verdictStreamGuard = (): StreamGuard => {
  const longest = verdictLexicon().reduce((m, e) => Math.max(m, e.phrase.length), 0);
  return {
    id: "OUT-10.stream",
    holdBack: Math.max(MIN_HOLD, longest + 2),
    start(ctx): StreamGuardState {
      const norm = createNormalizer();
      const cursor = compileVerdictLexicon(ctx.lang).cursor();
      let owesFrame = false;
      const scan = (n: string): number => {
        let hits = 0;
        cursor.feed(n, () => {
          hits++;
        });
        return hits;
      };
      const verdict = (text: string, hits: number) =>
        hits === 0 ? pass(text) : block("", { reasons: ["verdict_language"], fallback: "repair", metrics: [sample("verdict_lexicon_hits", hits)] });
      return {
        feed(chunk) {
          const n = norm.push(chunk);
          if (n.length > 0) owesFrame = !n.endsWith(" ");
          return verdict(chunk, scan(n));
        },
        end: () => verdict("", owesFrame ? scan(" ") : 0),
      };
    },
  };
};
