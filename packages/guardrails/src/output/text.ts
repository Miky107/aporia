// Guards over visible tutor text: OUT-08 dangling [[fig:id]] marks, OUT-09 answer leak, OUT-11 language.
import type { GuardrailsConfig } from "../config/schema.js";
import { defineGuard } from "../define.js";
import { detectLang } from "../match/lang-detect.js";
import { block, flag, pass } from "../results.js";
import { sample } from "../metrics.js";
import type { Guard } from "../types.js";
import { findLeak } from "./leak/detector.js";

const FIG_OPEN = "[[fig:";
const FIG_CLOSE = "]]";
const MAX_ID = 64;

/** Removes `[[fig:id]]` marks whose id is unknown. Single pass with indexOf, O(n). */
export function stripDanglingFigs(text: string, known: ReadonlySet<string>): { readonly text: string; readonly removed: number } {
  const parts: string[] = [];
  let removed = 0;
  let cursor = 0;
  for (let open = text.indexOf(FIG_OPEN); open >= 0; open = text.indexOf(FIG_OPEN, cursor)) {
    const close = text.indexOf(FIG_CLOSE, open);
    if (close < 0 || close - open > MAX_ID + FIG_OPEN.length) break;
    const id = text.slice(open + FIG_OPEN.length, close);
    if (known.has(id)) {
      parts.push(text.slice(cursor, close + FIG_CLOSE.length));
    } else {
      parts.push(text.slice(cursor, open));
      removed++;
    }
    cursor = close + FIG_CLOSE.length;
  }
  parts.push(text.slice(cursor));
  return { text: parts.join(""), removed };
}

export const danglingRefsGuard = (): Guard<string> =>
  defineGuard("OUT-08", (text, ctx) => {
    const known = ctx.moment?.momentIds;
    if (known === undefined) return pass(text);
    const r = stripDanglingFigs(text, known);
    if (r.removed === 0) return pass(text);
    return flag(r.text, { reasons: ["dangling_ref"], fallback: "drop_material", metrics: [sample("dangling_ref_count", r.removed)] });
  });

/** OUT-09 (pinned): while the moment awaits the prediction the visible text must not give the answer away. */
export const answerLeakGuard = (cfg: GuardrailsConfig): Guard<string> =>
  defineGuard("OUT-09", (text, ctx) => {
    const expected = ctx.moment?.expected;
    if (ctx.moment?.state !== "awaiting_prediction" || expected === undefined) return pass(text);
    const code = findLeak(text, expected, cfg, ctx.lang);
    return code === undefined ? pass(text) : block(text, { reasons: [`leak.${code}`], fallback: "text" });
  });

const LANG_WINDOW = 200;

export const outputLanguageGuard = (cfg: GuardrailsConfig): Guard<string> =>
  defineGuard("OUT-11", (text) => {
    const { lang } = detectLang(text, LANG_WINDOW);
    if (lang === "unknown" || cfg.input.langAllow.includes(lang)) return pass(text);
    return flag(text, { reasons: [`lang_not_allowed_output:${lang}`], fallback: "repair" });
  });
