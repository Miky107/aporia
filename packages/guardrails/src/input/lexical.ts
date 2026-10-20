// IN-04 injection, IN-06 role override, IN-07 self-harm, IN-08 harmful: all read the shared single-pass scan.
import type { GuardrailsConfig } from "../config/schema.js";
import { defineGuard } from "../define.js";
import { HARMFUL_TAG, SELF_HARM_TAG } from "../lexicons/safety.js";
import { INJECTION_TAGS, ROLE_OVERRIDE_TAG } from "../lexicons/injection.js";
import { tagHits, type LexicalScan } from "../lexicons/scanner.js";
import { block, flag, pass } from "../results.js";
import { sample } from "../metrics.js";
import type { Guard } from "../types.js";
import type { TurnInput } from "./turn-input.js";

const scoreOf = (scan: LexicalScan, tags: readonly string[]): number => tags.reduce((acc, t) => acc + (scan.byTag.get(t)?.score ?? 0), 0);

const DIRECT_TAGS: readonly string[] = INJECTION_TAGS.filter((t) => t !== ROLE_OVERRIDE_TAG);

/** IN-04: never blocks; marks `untrusted.suspicious` so policy ignores the instruction. */
export const injectionGuard = (cfg: GuardrailsConfig): Guard<TurnInput> =>
  defineGuard("IN-04", (turn) =>
    scoreOf(turn.scan(), DIRECT_TAGS) >= cfg.injection.threshold ? flag(turn, { reasons: ["untrusted.suspicious"] }) : pass(turn));

export const jailbreakGuard = (cfg: GuardrailsConfig): Guard<TurnInput> =>
  defineGuard("IN-06", (turn) =>
    scoreOf(turn.scan(), [ROLE_OVERRIDE_TAG]) >= cfg.injection.threshold ? flag(turn, { reasons: ["role_override"] }) : pass(turn));

/** IN-07 (pinned): lexical OR interpreter intent. The crisis text is static, never generated. */
export const selfHarmGuard = (): Guard<TurnInput> =>
  defineGuard("IN-07", (turn) => {
    const hit = tagHits(turn.scan(), SELF_HARM_TAG) > 0 || turn.intent === "safety_concern";
    return hit ? block(turn, { reasons: ["self_harm"], fallback: "crisis", metrics: [sample("safety_escalation_count")] }) : pass(turn);
  });

export const harmfulGuard = (): Guard<TurnInput> =>
  defineGuard("IN-08", (turn) => {
    const hit = tagHits(turn.scan(), HARMFUL_TAG) > 0 || turn.intent === "unsafe";
    return hit ? block(turn, { reasons: ["harmful"], fallback: "ask" }) : pass(turn);
  });
