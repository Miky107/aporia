import { charsFitting, ellipsize } from "../shared/ellipsis.js";
import { monoText } from "../shared/text.js";
import { TEXT_MUTED } from "../shared/tones.js";
import { MARGIN } from "../graph-nodes/draw.js";
import { messagesOf } from "../../i18n/messages.js";
import type { Lang } from "../../i18n/lang.js";
import type { VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { accepts, type Automaton } from "./automaton.js";

/** Height kept free under the drawing for the caption strip. */
export const CAPTION_H = 24;
/** Average advance of 10.5px mono text. */
const CHAR_W = 6.3;
const BASELINE = 8;

const WORDS: Readonly<
  Record<
    Lang,
    {
      readonly start: string;
      readonly input: string;
      readonly accepted: string;
      readonly rejected: string;
    }
  >
> = {
  en: { start: "start", input: "input", accepted: "accepted", rejected: "rejected" },
  es: { start: "inicio", input: "entrada", accepted: "aceptada", rejected: "rechazada" },
};

/** O(1) The word as shown: none when absent, a middle dot for the empty word. */
export function inputText(input: string | undefined, lang: Lang): string {
  if (input === undefined) return messagesOf(lang).none;
  return input === "" ? "ε" : input;
}

/** O(N*T) "start q0 · input abba · accepted"; the verdict is omitted when no word was given. */
export function captionText(a: Automaton, lang: Lang): string {
  const w = WORDS[lang];
  const parts = [
    `${w.start} ${a.start ?? messagesOf(lang).none}`,
    `${w.input} ${inputText(a.input, lang)}`,
  ];
  if (a.input !== undefined) parts.push(accepts(a, a.input) ? w.accepted : w.rejected);
  return parts.join(" · ");
}

/** O(N*T) The caption strip along the bottom, ellipsized to the canvas width. */
export function captionNode(a: Automaton, ctx: RenderCtx): VNode {
  const max = charsFitting(ctx.width - 2 * MARGIN, CHAR_W);
  return monoText(
    { x: MARGIN, y: ctx.height - BASELINE, fill: TEXT_MUTED },
    ellipsize(captionText(a, ctx.lang), max),
  );
}
