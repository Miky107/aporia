// PED-05 hedge cap and PED-07 span check run over the interpreter's output, never over model prose.
import type { GuardrailsConfig } from "../config/schema.js";
import { defineGuard } from "../define.js";
import { HEDGE_TAG } from "../lexicons/style.js";
import { tagHits } from "../lexicons/scanner.js";
import { normalizeForMatch } from "../match/normalize.js";
import { flag, pass } from "../results.js";
import type { Guard } from "../types.js";
import type { TurnInput } from "./turn-input.js";

export interface InterpretationInput {
  readonly turn: TurnInput;
  readonly confidence: number;
  readonly span?: string;
}

/** Safety net for the model: a hedged utterance can never be accepted with high confidence. */
export const hedgeCapGuard = (cfg: GuardrailsConfig): Guard<InterpretationInput> =>
  defineGuard("PED-05", (i) => {
    const cap = cfg.hedges.confidenceCap;
    if (tagHits(i.turn.scan(), HEDGE_TAG) === 0 || i.confidence <= cap) return pass(i);
    return flag({ ...i, confidence: cap }, { reasons: ["hedge_cap_applied"] });
  });

/** The span must be a (normalized) substring of the utterance; otherwise it is dropped. */
export const spanGuard = (): Guard<InterpretationInput> =>
  defineGuard("PED-07", (i) => {
    if (i.span === undefined) return pass(i);
    const needle = normalizeForMatch(i.span).text;
    if (i.turn.scan().normalized.includes(needle)) return pass(i);
    return flag({ turn: i.turn, confidence: i.confidence }, { reasons: ["span_mismatch"] });
  });
