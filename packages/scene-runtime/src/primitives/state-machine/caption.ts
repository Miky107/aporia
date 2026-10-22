import { charsFitting, ellipsize } from "../shared/ellipsis.js";
import { monoText } from "../shared/text.js";
import { TEXT_MUTED } from "../shared/tones.js";
import { MARGIN } from "../graph-nodes/draw.js";
import { message } from "../../a11y/template.js";
import { templateOf, type Locale } from "../../i18n/locale.js";
import type { VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { accepts, type Automaton } from "./automaton.js";

/** Height kept free under the drawing for the caption strip. */
export const CAPTION_H = 24;
/** Average advance of 10.5px mono text. */
const CHAR_W = 6.3;
const BASELINE = 8;

/** O(1) The word as shown: none when absent, epsilon for the empty word. */
export function inputText(input: string | undefined, locale: Locale): string {
  if (input === undefined) return templateOf(locale, "word.none");
  return input === "" ? "ε" : input;
}

/** O(N*T) "start q0 · input abba · accepted"; the verdict is omitted when no word was given. */
export function captionText(a: Automaton, locale: Locale): string {
  const parts = [
    message(
      "automaton.start",
      {
        state:
          a.states.find((s) => s.id === a.start)?.label ??
          a.start ??
          templateOf(locale, "word.none"),
      },
      locale,
    ),
    message("automaton.input", { word: inputText(a.input, locale) }, locale),
  ];
  if (a.input !== undefined)
    parts.push(
      templateOf(locale, accepts(a, a.input) ? "automaton.accepted" : "automaton.rejected"),
    );
  return parts.join(" · ");
}

/** O(N*T) The caption strip along the bottom, ellipsized to the canvas width. */
export function captionNode(a: Automaton, ctx: RenderCtx): VNode {
  const max = charsFitting(ctx.width - 2 * MARGIN, CHAR_W);
  return monoText(
    { x: MARGIN, y: ctx.height - BASELINE, fill: TEXT_MUTED },
    ellipsize(captionText(a, ctx.locale), max),
  );
}
