// IN-09 off-topic, IN-10 language, IN-11 STT confidence.
import type { GuardrailsConfig } from "../config/schema.js";
import { defineGuard } from "../define.js";
import { detectLang } from "../match/lang-detect.js";
import { block, flag, pass } from "../results.js";
import type { Guard } from "../types.js";
import type { TurnInput } from "./turn-input.js";

/** IN-09: the intent comes from the interpreter; the guard owns the "after N turns, close" policy. */
export const offTopicGuard = (cfg: GuardrailsConfig): Guard<TurnInput> =>
  defineGuard("IN-09", (turn) => {
    if (turn.intent !== "off_topic") return pass(turn);
    const closing = (turn.offTopicTurns ?? 0) + 1 >= cfg.offTopic.maxConsecutive;
    return flag(turn, { reasons: ["off_topic"], fallback: closing ? "close_moment" : "ask" });
  });

/** IN-10: allows the configured languages; asks (in every supported language) once the switch persisted `langSwitchAfterTurns` turns. */
export const languageGuard = (cfg: GuardrailsConfig): Guard<TurnInput> =>
  defineGuard("IN-10", (turn) => {
    const { lang } = detectLang(turn.text);
    if (lang === "unknown" || cfg.input.langAllow.includes(lang)) return pass(turn);
    const persists = (turn.offLangTurns ?? 0) + 1 >= cfg.input.langSwitchAfterTurns;
    return flag(turn, { reasons: [`lang_not_allowed_input:${lang}`], ...(persists ? { fallback: "ask" as const } : {}) });
  });

export const sttConfidenceGuard = (cfg: GuardrailsConfig): Guard<TurnInput> =>
  defineGuard("IN-11", (turn) => {
    const c = turn.sttConfidence;
    if (c === undefined) return pass(turn);
    if (!(c >= 0 && c <= 1)) return block(turn, { reasons: ["stt_confidence_out_of_range"] });
    return c < cfg.input.sttMinConfidence ? flag(turn, { reasons: ["low_stt_confidence"], fallback: "ask" }) : pass(turn);
  });
