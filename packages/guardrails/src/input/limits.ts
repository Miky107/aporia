// IN-01 body limits (block) and IN-02 oversized utterance (keep the tail, mark the cut).
import type { GuardrailsConfig } from "../config/schema.js";
import { defineGuard } from "../define.js";
import { block, flag, pass } from "../results.js";
import type { Guard } from "../types.js";
import type { TurnInput } from "./turn-input.js";

export const TRUNCATION_MARK = "[…recortado] ";

interface Limit {
  readonly reason: string;
  readonly exceeded: (t: TurnInput, cfg: GuardrailsConfig) => boolean;
}

const LIMITS: readonly Limit[] = [
  { reason: "body_too_large", exceeded: (t, c) => (t.bodyBytes ?? 0) > c.input.maxBodyBytes },
  { reason: "goal_too_long", exceeded: (t, c) => (t.goal?.length ?? 0) > c.input.maxChars.goal },
  { reason: "too_many_words", exceeded: (t, c) => (t.wordsCount ?? 0) > c.input.maxChars.words },
];

export const bodyLimitGuard = (cfg: GuardrailsConfig): Guard<TurnInput> =>
  defineGuard("IN-01", (turn) => {
    const reasons = LIMITS.filter((l) => l.exceeded(turn, cfg)).map((l) => l.reason);
    return reasons.length === 0 ? pass(turn) : block(turn, { reasons });
  });

export const truncateGuard = (cfg: GuardrailsConfig): Guard<TurnInput> =>
  defineGuard("IN-02", (turn) => {
    const max = cfg.input.maxChars.utterance;
    if (turn.text.length <= max) return pass(turn);
    const tail = turn.text.slice(turn.text.length - max);
    return flag(turn.withText(TRUNCATION_MARK + tail), { reasons: ["input_truncated"] });
  });
