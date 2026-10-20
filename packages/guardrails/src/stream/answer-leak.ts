// OUT-09.stream (pinned via OUT-09): incremental answer-leak detection with a bounded hold-back.
import type { GuardrailsConfig } from "../config/schema.js";
import { createLeakDetector, type LeakDetector } from "../output/leak/detector.js";
import { block, pass } from "../results.js";
import type { GuardContext, GuardResult, StreamGuard, StreamGuardState } from "../types.js";

const verdictOf = (text: string, code: string | undefined): GuardResult<string> =>
  code === undefined ? pass(text) : block("", { reasons: [`leak.${code}`], fallback: "text" });

function detectorFor(ctx: GuardContext, cfg: GuardrailsConfig): LeakDetector | undefined {
  const expected = ctx.moment?.expected;
  return ctx.moment?.state === "awaiting_prediction" && expected !== undefined ? createLeakDetector(expected, cfg, ctx.lang) : undefined;
}

export const answerLeakStreamGuard = (cfg: GuardrailsConfig): StreamGuard => ({
  id: "OUT-09.stream",
  holdBack: cfg.answerLeak.holdBackChars,
  start(ctx): StreamGuardState {
    const det = detectorFor(ctx, cfg);
    return {
      feed: (chunk) => verdictOf(chunk, det?.feed(chunk)),
      end: () => verdictOf("", det?.end()),
    };
  },
});
